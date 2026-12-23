import React from 'react'
import { FiCheck, FiLoader, FiX } from 'react-icons/fi'
import { SOURCE_STEPS } from '../../../context/AnalysisContext'
import type { AnalysisPhase, AnalysisSourceType } from '../../../context/AnalysisContext'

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
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-primary-dark">
                        {isCompleted ? 'Analysis complete' : 'Analyzing workspace'}
                    </div>
                    <h3
                        title={label}
                        className="text-base font-bold text-swamp-950 truncate mt-0.5"
                    >
                        {label}
                    </h3>
                </div>
                <span className="font-mono text-sm font-bold text-primary-dark tabular-nums shrink-0">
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
                    className="h-2.5 w-full rounded-full bg-swamp-100 overflow-hidden"
                >
                    <div
                        className="h-full rounded-full bg-gradient-to-r from-primary to-bright-turquoise-400 transition-all duration-300 ease-out"
                        style={{ width: `${Math.max(2, Math.min(100, progress))}%` }}
                    />
                </div>
                <p className="font-mono text-xs text-swamp-700 truncate">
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
                                    ? 'font-semibold text-swamp-950'
                                    : isDone
                                      ? 'text-swamp-700'
                                      : 'text-swamp-400'
                            }`}
                        >
                            <span
                                aria-hidden="true"
                                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                    isDone
                                        ? 'bg-bright-turquoise-100 text-primary-dark'
                                        : isCurrent
                                          ? 'bg-primary/15 text-primary-dark'
                                          : 'bg-swamp-100 text-swamp-400'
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
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-swamp-200 bg-white text-xs font-semibold text-swamp-700 hover:border-red-300 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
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
