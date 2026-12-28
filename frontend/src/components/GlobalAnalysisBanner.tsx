import React from 'react'
import { FiAlertCircle, FiArrowRight, FiCheckCircle, FiLoader, FiX } from 'react-icons/fi'
import { useAnalysisContext } from '../context/AnalysisContext'

export const GlobalAnalysisBanner: React.FC = () => {
    const {
        isRunning,
        isProgressPanelVisible,
        label,
        progress,
        detail,
        readyProjectName,
        backgroundError,
        cancelAnalysis,
        openReadyAnalysis,
        dismissReadyNotice,
        dismissBackgroundError,
    } = useAnalysisContext()

    if (isRunning && !isProgressPanelVisible) {
        return (
            <div
                role="status"
                aria-live="polite"
                className="fixed bottom-5 right-5 z-40 w-80 rounded-xl bg-white/95 dark:bg-swamp-950/95 backdrop-blur-md border border-swamp-200 dark:border-swamp-800 shadow-lg p-3.5 space-y-2 animate-fadeIn"
            >
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <FiLoader className="w-3.5 h-3.5 text-primary-dark dark:text-bright-turquoise-400 animate-spin shrink-0" aria-hidden={true} />
                        <span className="text-xs font-bold text-swamp-950 dark:text-swamp-50 truncate" title={label}>
                            {label || 'Analyzing project'}
                        </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-xs font-semibold text-primary-dark dark:text-bright-turquoise-400 tabular-nums">
                            {progress}%
                        </span>
                        <button
                            type="button"
                            onClick={() => void cancelAnalysis()}
                            aria-label="Cancel analysis"
                            title="Cancel analysis"
                            className="p-1 rounded-md text-swamp-400 hover:text-red-600 dark:hover:text-rose-300 hover:bg-red-50 dark:hover:bg-rose-950/60 transition-colors cursor-pointer"
                        >
                            <FiX className="w-3.5 h-3.5" aria-hidden={true} />
                        </button>
                    </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-swamp-100 dark:bg-swamp-800 overflow-hidden">
                    <div
                        className="h-full rounded-full bg-bright-turquoise-500 dark:bg-bright-turquoise-400 transition-all duration-300"
                        style={{ width: `${Math.max(2, Math.min(100, progress))}%` }}
                    />
                </div>
                <p className="font-mono text-[11px] text-swamp-600 dark:text-swamp-300 truncate">{detail || 'Analyzing...'}</p>
            </div>
        )
    }

    if (readyProjectName) {
        return (
            <div
                role="status"
                aria-live="polite"
                className="fixed bottom-5 right-5 z-40 flex items-center gap-3 rounded-xl bg-swamp-950 text-white border border-swamp-800 shadow-lg px-4 py-3 animate-fadeIn"
            >
                <FiCheckCircle className="w-4 h-4 text-bright-turquoise-300 shrink-0" aria-hidden={true} />
                <div className="min-w-0">
                    <div className="text-xs font-semibold truncate max-w-48">
                        Analysis ready · {readyProjectName}
                    </div>
                </div>
                <button
                    type="button"
                    onClick={openReadyAnalysis}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-bright-turquoise-400 text-swamp-950 text-xs font-bold hover:bg-bright-turquoise-300 transition-colors cursor-pointer shrink-0"
                >
                    Open
                    <FiArrowRight className="w-3 h-3" aria-hidden={true} />
                </button>
                <button
                    type="button"
                    onClick={dismissReadyNotice}
                    aria-label="Dismiss notification"
                    className="p-1 rounded-md text-swamp-400 hover:text-white transition-colors cursor-pointer"
                >
                    <FiX className="w-3.5 h-3.5" aria-hidden={true} />
                </button>
            </div>
        )
    }

    if (backgroundError) {
        return (
            <div
                role="alert"
                className="fixed bottom-5 right-5 z-40 w-80 flex items-start gap-2.5 rounded-xl bg-red-50 dark:bg-rose-950/95 text-red-900 dark:text-rose-100 border border-red-200 dark:border-rose-800 shadow-lg p-3.5 animate-fadeIn"
            >
                <FiAlertCircle className="w-4 h-4 text-red-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden={true} />
                <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-xs font-bold">Analysis failed</div>
                    <p className="text-xs text-red-700 dark:text-rose-200 break-words">{backgroundError}</p>
                </div>
                <button
                    type="button"
                    onClick={dismissBackgroundError}
                    aria-label="Dismiss error"
                    className="p-1 rounded-md text-red-400 hover:text-red-700 dark:hover:text-rose-200 hover:bg-red-100 dark:hover:bg-rose-900 transition-colors cursor-pointer shrink-0"
                >
                    <FiX className="w-3.5 h-3.5" aria-hidden={true} />
                </button>
            </div>
        )
    }

    return null
}

export default GlobalAnalysisBanner
