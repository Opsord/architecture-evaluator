import React from 'react'
import { FiCheck, FiLoader, FiX } from 'react-icons/fi'
import { SOURCE_STEPS } from '../../../context/analysisSteps'
import type { AnalysisPhase, AnalysisSourceType } from '../../../context/analysisSteps'

interface AnalysisProgressPanelProps {
    source: AnalysisSourceType
    label: string
    phase: AnalysisPhase
    progress: number
    detail: string
    onCancel: () => void
}

export const AnalysisProgressPanel: React.FC<AnalysisProgressPanelProps> = ({
    source,
    label,
    phase,
    progress,
    detail,
    onCancel,
}) => {
    const steps = SOURCE_STEPS[source]
    const currentIndex = steps.findIndex((step) => step.id === phase)
    const isCompleted = phase === 'completed'

    return (
        <div className="space-y-5" role="status" aria-live="polite">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-primary-dark dark:text-bright-turquoise-400">
                        {isCompleted ? 'Analysis complete' : 'Analyzing workspace'}
                    </div>
                    <h3
                        title={label}
                        className="text-base font-bold text-swamp-950 dark:text-swamp-50 truncate mt-0.5"
                    >
                        {label}
                    </h3>
                </div>
                <span className="font-mono text-sm font-bold text-primary-dark dark:text-bright-turquoise-400 tabular-nums shrink-0">
                    {progress}%
                </span>
            </div>

            <div className="space-y-1.5">
                <div
                    role="progressbar"
                    aria-valuenow={progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Analysis progress"
                    className="h-2.5 w-full rounded-full bg-swamp-100 dark:bg-swamp-800 overflow-hidden"
                >
                    <div
                        className="h-full rounded-full bg-bright-turquoise-500 dark:bg-bright-turquoise-400 transition-all duration-300 ease-out"
                        style={{ width: `${Math.max(2, Math.min(100, progress))}%` }}
                    />
                </div>
                <p className="font-mono text-xs text-swamp-700 dark:text-swamp-300 truncate">
                    {detail || 'Working...'}
                </p>
            </div>

            <ol className="space-y-2">
                {steps.map((step, idx) => {
                    const isDone = isCompleted || (currentIndex >= 0 && idx < currentIndex)
                    const isCurrent = !isCompleted && idx === currentIndex
                    return (
                        <li
                            key={step.id}
                            className={`flex items-center gap-2.5 text-xs ${
                                isCurrent
                                    ? 'font-semibold text-swamp-950 dark:text-swamp-50'
                                    : isDone
                                      ? 'text-swamp-700 dark:text-swamp-200'
                                      : 'text-swamp-400 dark:text-swamp-500'
                            }`}
                        >
                            <span
                                aria-hidden="true"
                                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                    isDone
                                        ? 'bg-bright-turquoise-100 dark:bg-bright-turquoise-950 text-primary-dark dark:text-bright-turquoise-300'
                                        : isCurrent
                                          ? 'bg-primary/15 dark:bg-bright-turquoise-900/60 text-primary-dark dark:text-bright-turquoise-300'
                                          : 'bg-swamp-100 dark:bg-swamp-800 text-swamp-400 dark:text-swamp-500'
                                }`}
                            >
                                {isDone ? (
                                    <FiCheck className="w-3 h-3" />
                                ) : isCurrent ? (
                                    <FiLoader className="w-3 h-3 animate-spin" />
                                ) : (
                                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                                )}
                            </span>
                            <span>{step.label}</span>
                        </li>
                    )
                })}
            </ol>

            {!isCompleted && (
                <div className="pt-1 flex justify-end">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-swamp-200 dark:border-swamp-700 bg-white dark:bg-swamp-900 text-xs font-semibold text-swamp-700 dark:text-swamp-200 hover:border-red-300 dark:hover:border-rose-600 hover:text-red-700 dark:hover:text-rose-300 hover:bg-red-50 dark:hover:bg-rose-950/60 transition-colors cursor-pointer"
                    >
                        <FiX className="w-3.5 h-3.5" aria-hidden={true} />
                        Cancel
                    </button>
                </div>
            )}
        </div>
    )
}

export default AnalysisProgressPanel
