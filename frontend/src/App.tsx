import { useCallback, useEffect, useState } from 'react'
import Layout from './components/Layout'
import { configureDesktopApi } from './services/api'
import {
    isDesktopRuntime,
    restartDesktopBackend,
    waitForDesktopBackend,
} from './services/desktopRuntime'

function App() {
    const isDesktop = isDesktopRuntime()
    const [backendReady, setBackendReady] = useState(!isDesktop)
    const [startupError, setStartupError] = useState<string | null>(null)
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        if (!isDesktop) {
            return
        }

        const controller = new AbortController()
        setBackendReady(false)
        setStartupError(null)

        void waitForDesktopBackend(controller.signal)
            .then(({ url, token }) => {
                if (controller.signal.aborted) return
                configureDesktopApi(url, token)
                setBackendReady(true)
            })
            .catch((error: unknown) => {
                if (controller.signal.aborted) return
                const message =
                    error instanceof Error
                        ? error.message
                        : 'Failed to start the local analysis engine.'
                setStartupError(message)
            })

        return () => {
            controller.abort()
        }
    }, [isDesktop, attempt])

    const handleRetry = useCallback(() => {
        setStartupError(null)
        void restartDesktopBackend()
            .catch(() => {
                // Handled by subsequent waitForDesktopBackend attempt
            })
            .finally(() => {
                setAttempt((prev) => prev + 1)
            })
    }, [])

    if (!backendReady) {
        return (
            <div
                className="min-h-screen flex items-center justify-center bg-swamp-950 text-swamp-50 p-6"
                style={{
                    backgroundImage:
                        'linear-gradient(to right, rgba(6, 222, 186, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(6, 222, 186, 0.06) 1px, transparent 1px)',
                    backgroundSize: '32px 32px',
                }}
            >
                <div className="max-w-md w-full rounded-2xl border border-swamp-800 bg-swamp-900/90 backdrop-blur-md p-6 shadow-2xl space-y-5">
                    <div className="flex items-center gap-3.5">
                        <div className="relative shrink-0 p-1.5">
                            <span aria-hidden="true" className="absolute top-0 left-0 w-2 h-2 border-t border-l border-bright-turquoise-400" />
                            <span aria-hidden="true" className="absolute top-0 right-0 w-2 h-2 border-t border-r border-bright-turquoise-400" />
                            <span aria-hidden="true" className="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-bright-turquoise-400" />
                            <span aria-hidden="true" className="absolute bottom-0 right-0 w-2 h-2 border-b border-r border-bright-turquoise-400" />
                            <img
                                src={`${import.meta.env.BASE_URL}archev-icon.svg`}
                                alt="ArchEv"
                                width={36}
                                height={36}
                                className="w-9 h-9"
                            />
                        </div>
                        <div className="min-w-0">
                            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-bright-turquoise-400">
                                ArchEv // Desktop Engine
                            </div>
                            <div className="flex items-center gap-2.5 mt-0.5">
                                {!startupError && (
                                    <span className="h-3.5 w-3.5 rounded-full border-2 border-bright-turquoise-400 border-t-transparent animate-spin shrink-0" />
                                )}
                                <h1 className="text-base font-bold tracking-tight text-white">
                                    {startupError
                                        ? 'Unable to start analysis engine'
                                        : 'Starting Architecture Evaluator engine...'}
                                </h1>
                            </div>
                        </div>
                    </div>
                    {startupError ? (
                        <div className="space-y-4">
                            <p className="text-sm text-rose-300 break-words font-mono bg-rose-950/40 border border-rose-500/30 rounded-xl px-3.5 py-2.5">
                                {startupError}
                            </p>
                            <button
                                type="button"
                                onClick={handleRetry}
                                className="px-4 py-2 rounded-xl bg-bright-turquoise-400 hover:bg-bright-turquoise-300 text-swamp-950 text-sm font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-300"
                            >
                                Retry
                            </button>
                        </div>
                    ) : (
                        <p className="text-sm text-swamp-200/80 leading-relaxed">
                            Initializing the embedded Java analysis service. First launch may take a few seconds.
                        </p>
                    )}
                </div>
            </div>
        )
    }

    return <Layout />
}

export default App
