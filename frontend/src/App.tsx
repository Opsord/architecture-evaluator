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
            <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-6">
                <div className="max-w-md w-full rounded-xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl space-y-4">
                    <div className="flex items-center gap-3">
                        {!startupError && (
                            <span className="h-4 w-4 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
                        )}
                        <h1 className="text-base font-semibold tracking-tight">
                            {startupError
                                ? 'Unable to start analysis engine'
                                : 'Starting Architecture Evaluator engine...'}
                        </h1>
                    </div>
                    {startupError ? (
                        <>
                            <p className="text-sm text-rose-300 break-words">{startupError}</p>
                            <button
                                type="button"
                                onClick={handleRetry}
                                className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-medium transition-colors cursor-pointer"
                            >
                                Retry
                            </button>
                        </>
                    ) : (
                        <p className="text-sm text-slate-400">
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
