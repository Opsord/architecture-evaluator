import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'

export interface DesktopBackendStatus {
    url: string | null
    token: string | null
    ready: boolean
    error: string | null
}

export function isDesktopRuntime(): boolean {
    return isTauri()
}

export async function getDesktopBackendStatus(): Promise<DesktopBackendStatus> {
    return invoke<DesktopBackendStatus>('get_backend_status')
}

export async function restartDesktopBackend(): Promise<DesktopBackendStatus> {
    return invoke<DesktopBackendStatus>('restart_backend')
}

export async function pickLocalProjectFolder(): Promise<string | null> {
    return invoke<string | null>('pick_project_folder')
}

export async function waitForDesktopBackend(
    signal?: AbortSignal,
): Promise<{ url: string; token: string }> {
    const initial = await getDesktopBackendStatus()
    if (initial.ready && initial.url && initial.token) {
        return { url: initial.url, token: initial.token }
    }
    if (initial.error) {
        throw new Error(initial.error)
    }

    return new Promise((resolve, reject) => {
        let settled = false
        let unlistenReady: (() => void) | null = null
        let unlistenError: (() => void) | null = null
        let pollTimer: number | null = null

        const cleanup = () => {
            if (pollTimer !== null) {
                window.clearInterval(pollTimer)
                pollTimer = null
            }
            unlistenReady?.()
            unlistenError?.()
            signal?.removeEventListener('abort', onAbort)
        }

        const finishResolve = (url: string, token: string) => {
            if (settled) return
            settled = true
            cleanup()
            resolve({ url, token })
        }

        const finishReject = (err: Error) => {
            if (settled) return
            settled = true
            cleanup()
            reject(err)
        }

        const onAbort = () => {
            finishReject(new Error('Startup cancelled.'))
        }

        if (signal?.aborted) {
            onAbort()
            return
        }
        signal?.addEventListener('abort', onAbort)

        void listen<DesktopBackendStatus>('backend-ready', (event) => {
            const payload = event.payload
            if (payload.ready && payload.url && payload.token) {
                finishResolve(payload.url, payload.token)
            }
        }).then((unlisten) => {
            if (settled) {
                unlisten()
            } else {
                unlistenReady = unlisten
            }
        })

        void listen<DesktopBackendStatus>('backend-error', (event) => {
            finishReject(new Error(event.payload.error ?? 'Failed to start the local analysis engine.'))
        }).then((unlisten) => {
            if (settled) {
                unlisten()
            } else {
                unlistenError = unlisten
            }
        })

        pollTimer = window.setInterval(() => {
            void getDesktopBackendStatus()
                .then((status) => {
                    if (status.ready && status.url && status.token) {
                        finishResolve(status.url, status.token)
                    } else if (status.error) {
                        finishReject(new Error(status.error))
                    }
                })
                .catch((err: unknown) => {
                    finishReject(err instanceof Error ? err : new Error(String(err)))
                })
        }, 400)
    })
}
