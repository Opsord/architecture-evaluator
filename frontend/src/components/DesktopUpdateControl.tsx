import React, { useCallback, useEffect, useRef, useState } from 'react'
import { FiCheck, FiDownload, FiRefreshCw } from 'react-icons/fi'
import { isDesktopRuntime } from '../services/desktopRuntime'
import {
    checkForDesktopUpdate,
    relaunchDesktopApp,
    type DesktopUpdateHandle,
} from '../services/desktopUpdater'

type UpdatePhase =
    | 'idle'
    | 'checking'
    | 'available'
    | 'downloading'
    | 'restarting'
    | 'up-to-date'
    | 'error'

interface DesktopUpdateControlProps {
    collapsed?: boolean
}

const DesktopUpdateControl: React.FC<DesktopUpdateControlProps> = ({ collapsed = false }) => {
    const isDesktop = isDesktopRuntime()
    const [phase, setPhase] = useState<UpdatePhase>('idle')
    const [update, setUpdate] = useState<DesktopUpdateHandle | null>(null)
    const [progressPercent, setProgressPercent] = useState<number | null>(null)
    const [errorMessage, setErrorMessage] = useState<string | null>(null)
    const upToDateTimerRef = useRef<number | null>(null)

    const clearUpToDateTimer = () => {
        if (upToDateTimerRef.current !== null) {
            window.clearTimeout(upToDateTimerRef.current)
            upToDateTimerRef.current = null
        }
    }

    const runCheck = useCallback(async (silent: boolean) => {
        clearUpToDateTimer()
        setErrorMessage(null)
        if (!silent) {
            setPhase('checking')
        }

        try {
            const available = await checkForDesktopUpdate()
            if (available) {
                setUpdate(available)
                setPhase('available')
            } else {
                setUpdate(null)
                if (silent) {
                    setPhase('idle')
                } else {
                    setPhase('up-to-date')
                    upToDateTimerRef.current = window.setTimeout(() => {
                        setPhase('idle')
                    }, 4000)
                }
            }
        } catch (err: unknown) {
            if (silent) {
                setPhase('idle')
                return
            }
            const message = err instanceof Error ? err.message : 'Unable to check for updates.'
            setErrorMessage(message)
            setPhase('error')
        }
    }, [])

    useEffect(() => {
        if (!isDesktop) return
        void runCheck(true)
        return () => {
            clearUpToDateTimer()
        }
    }, [isDesktop, runCheck])

    const handleInstall = async () => {
        if (!update) return
        setErrorMessage(null)
        setProgressPercent(0)
        setPhase('downloading')

        try {
            await update.downloadAndInstall((progress) => {
                setProgressPercent(progress.percent)
            })
            setPhase('restarting')
            await relaunchDesktopApp()
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Failed to install update.'
            setErrorMessage(message)
            setPhase('error')
        }
    }

    if (!isDesktop) {
        return null
    }

    if (collapsed) {
        const hasUpdate = phase === 'available' && update !== null
        const isBusy = phase === 'checking' || phase === 'downloading' || phase === 'restarting'
        const title = hasUpdate
            ? `Update available: v${update.version}`
            : phase === 'downloading'
              ? `Downloading update${progressPercent !== null ? ` (${progressPercent}%)` : '...'}`
              : phase === 'up-to-date'
                ? 'App is up to date'
                : 'Check for updates'

        return (
            <button
                type="button"
                aria-label={title}
                title={title}
                disabled={isBusy}
                onClick={() => {
                    if (hasUpdate) {
                        void handleInstall()
                    } else {
                        void runCheck(false)
                    }
                }}
                className={`relative inline-flex items-center justify-center w-9 h-9 rounded-xl transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 ${
                    hasUpdate
                        ? 'bg-bright-turquoise-100 dark:bg-bright-turquoise-950 text-bright-turquoise-900 dark:text-bright-turquoise-200 hover:bg-bright-turquoise-200 dark:hover:bg-bright-turquoise-900 border border-bright-turquoise-300 dark:border-bright-turquoise-700'
                        : 'text-swamp-600 dark:text-swamp-300 hover:text-swamp-950 dark:hover:text-white hover:bg-bright-turquoise-50 dark:hover:bg-swamp-900'
                }`}
            >
                {hasUpdate ? (
                    <FiDownload className="w-4 h-4" aria-hidden={true} />
                ) : phase === 'up-to-date' ? (
                    <FiCheck className="w-4 h-4 text-bright-turquoise-700" aria-hidden={true} />
                ) : (
                    <FiRefreshCw
                        className={`w-4 h-4 ${isBusy ? 'animate-spin' : ''}`}
                        aria-hidden={true}
                    />
                )}
                {hasUpdate && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-bright-turquoise-600" />
                )}
            </button>
        )
    }

    if (phase === 'available' && update) {
        return (
            <div className="w-full rounded-xl bg-bright-turquoise-50/90 dark:bg-bright-turquoise-950/70 border border-bright-turquoise-200 dark:border-bright-turquoise-800 p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-swamp-950 dark:text-swamp-50">Update available</span>
                    <span className="font-mono text-[11px] text-bright-turquoise-800 dark:text-bright-turquoise-300">
                        v{update.version}
                    </span>
                </div>
                <button
                    type="button"
                    onClick={() => void handleInstall()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 hover:bg-swamp-800 dark:hover:bg-bright-turquoise-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
                >
                    <FiDownload className="w-3.5 h-3.5" aria-hidden={true} />
                    Install &amp; Restart
                </button>
            </div>
        )
    }

    if (phase === 'downloading' || phase === 'restarting') {
        return (
            <div className="w-full rounded-xl bg-swamp-50 dark:bg-swamp-900 border border-swamp-200 dark:border-swamp-800 px-2.5 py-2 flex flex-col gap-1.5 text-xs text-swamp-800 dark:text-swamp-100">
                <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">
                        {phase === 'restarting' ? 'Restarting...' : 'Downloading update...'}
                    </span>
                    {phase === 'downloading' && progressPercent !== null && (
                        <span className="font-mono text-[11px]">{progressPercent}%</span>
                    )}
                </div>
                {phase === 'downloading' && (
                    <div className="w-full h-1.5 rounded-full bg-swamp-200 dark:bg-swamp-800 overflow-hidden">
                        <div
                            className="h-full bg-bright-turquoise-600 dark:bg-bright-turquoise-400 transition-all duration-150"
                            style={{ width: `${progressPercent ?? 30}%` }}
                        />
                    </div>
                )}
            </div>
        )
    }

    return (
        <div className="w-full flex flex-col gap-1">
            <button
                type="button"
                disabled={phase === 'checking'}
                onClick={() => void runCheck(false)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-swamp-700 dark:text-swamp-200 hover:text-swamp-950 dark:hover:text-white hover:bg-bright-turquoise-50 dark:hover:bg-swamp-900 border border-transparent hover:border-bright-turquoise-200 dark:hover:border-swamp-700 transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
            >
                {phase === 'up-to-date' ? (
                    <>
                        <FiCheck className="w-3.5 h-3.5 text-bright-turquoise-700 dark:text-bright-turquoise-400" aria-hidden={true} />
                        Up to date
                    </>
                ) : (
                    <>
                        <FiRefreshCw
                            className={`w-3.5 h-3.5 ${phase === 'checking' ? 'animate-spin' : ''}`}
                            aria-hidden={true}
                        />
                        {phase === 'checking' ? 'Checking...' : 'Check for updates'}
                    </>
                )}
            </button>
            {phase === 'error' && errorMessage && (
                <p className="text-[11px] text-red-700 dark:text-rose-300 text-center px-1 line-clamp-2" title={errorMessage}>
                    {errorMessage}
                </p>
            )}
        </div>
    )
}

export default DesktopUpdateControl
