import { check, type DownloadEvent, type Update } from '@tauri-apps/plugin-updater'
import { relaunch } from '@tauri-apps/plugin-process'
import { isDesktopRuntime } from './desktopRuntime'

export interface DesktopUpdateProgress {
    downloaded: number
    total: number | null
    percent: number | null
}

export interface DesktopUpdateHandle {
    version: string
    currentVersion: string
    body?: string
    downloadAndInstall: (onProgress?: (progress: DesktopUpdateProgress) => void) => Promise<void>
}

function wrapUpdate(update: Update): DesktopUpdateHandle {
    return {
        version: update.version,
        currentVersion: update.currentVersion,
        body: update.body,
        downloadAndInstall: async (onProgress) => {
            let downloaded = 0
            let total: number | null = null

            await update.downloadAndInstall((event: DownloadEvent) => {
                if (event.event === 'Started') {
                    total = event.data.contentLength ?? null
                    downloaded = 0
                    onProgress?.({
                        downloaded,
                        total,
                        percent: total && total > 0 ? 0 : null,
                    })
                } else if (event.event === 'Progress') {
                    downloaded += event.data.chunkLength
                    const percent =
                        total && total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : null
                    onProgress?.({ downloaded, total, percent })
                } else if (event.event === 'Finished') {
                    onProgress?.({
                        downloaded: total ?? downloaded,
                        total,
                        percent: 100,
                    })
                }
            })
        },
    }
}

export async function checkForDesktopUpdate(): Promise<DesktopUpdateHandle | null> {
    if (!isDesktopRuntime()) {
        return null
    }
    const update = await check()
    return update ? wrapUpdate(update) : null
}

export async function relaunchDesktopApp(): Promise<void> {
    if (!isDesktopRuntime()) {
        return
    }
    await relaunch()
}
