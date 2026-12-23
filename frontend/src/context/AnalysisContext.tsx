import axios from 'axios'
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useNavigation } from './NavigationContext'
import { useProjectContext } from './ProjectContext'
import {
    cancelAnalysisJob,
    extractApiErrorMessage,
    getAnalysisJobStatus,
    isRequestCanceled,
    startGitHubRepoJob,
    startLocalProjectJob,
    startProjectUploadJob,
} from '../services/api'
import type { AnalysisJobStage, AnalysisJobStatusDTO } from '../services/api'
import { zipFolderFiles } from '../services/folderZipper'
import type { FilteredFolderSelection } from '../services/folderZipper'

export type AnalysisSourceType = 'zip' | 'folder-web' | 'folder-desktop' | 'github'

export type AnalysisPhase =
    | 'idle'
    | 'packaging'
    | 'uploading'
    | 'downloading'
    | 'extracting'
    | 'scanning'
    | 'analyzing'
    | 'completed'
    | 'error'

export interface AnalysisStepMeta {
    id: AnalysisPhase
    label: string
}

export const SOURCE_STEPS: Record<AnalysisSourceType, AnalysisStepMeta[]> = {
    zip: [
        { id: 'uploading', label: 'Uploading archive' },
        { id: 'extracting', label: 'Extracting files' },
        { id: 'scanning', label: 'Scanning project' },
        { id: 'analyzing', label: 'Analyzing architecture' },
    ],
    'folder-web': [
        { id: 'packaging', label: 'Packaging folder' },
        { id: 'uploading', label: 'Uploading archive' },
        { id: 'extracting', label: 'Extracting files' },
        { id: 'scanning', label: 'Scanning project' },
        { id: 'analyzing', label: 'Analyzing architecture' },
    ],
    'folder-desktop': [
        { id: 'scanning', label: 'Scanning project' },
        { id: 'analyzing', label: 'Analyzing architecture' },
    ],
    github: [
        { id: 'downloading', label: 'Downloading repository' },
        { id: 'extracting', label: 'Extracting files' },
        { id: 'scanning', label: 'Scanning project' },
        { id: 'analyzing', label: 'Analyzing architecture' },
    ],
}

export interface AnalysisState {
    isRunning: boolean
    phase: AnalysisPhase
    source: AnalysisSourceType | null
    label: string
    progress: number
    detail: string
    errorMessage: string | null
    backgroundError: string | null
    readyProjectName: string | null
    isProgressPanelVisible: boolean
}

interface AnalysisContextValue extends AnalysisState {
    startUploadAnalysis: (file: File) => Promise<void>
    startWebFolderAnalysis: (selection: FilteredFolderSelection) => Promise<void>
    startDesktopFolderAnalysis: (folderPath: string) => Promise<void>
    startGitHubAnalysis: (repoUrl: string) => Promise<void>
    cancelAnalysis: () => Promise<void>
    clearError: () => void
    dismissBackgroundError: () => void
    openReadyAnalysis: () => void
    dismissReadyNotice: () => void
    setProgressPanelVisible: (visible: boolean) => void
}

const POLL_INTERVAL_MS = 400
const COMPLETE_REDIRECT_DELAY_MS = 350

const INITIAL_STATE: AnalysisState = {
    isRunning: false,
    phase: 'idle',
    source: null,
    label: '',
    progress: 0,
    detail: '',
    errorMessage: null,
    backgroundError: null,
    readyProjectName: null,
    isProgressPanelVisible: false,
}

function formatBytesMb(bytes: number): string {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function mapBackendStageToPhase(stage: AnalysisJobStage): AnalysisPhase {
    switch (stage) {
        case 'DOWNLOADING':
            return 'downloading'
        case 'EXTRACTING':
            return 'extracting'
        case 'SCANNING':
            return 'scanning'
        case 'ANALYZING':
            return 'analyzing'
        case 'COMPLETED':
            return 'completed'
        case 'FAILED':
            return 'error'
        default:
            return 'scanning'
    }
}

function mapBackendProgress(source: AnalysisSourceType, backendProgress: number): number {
    const clamped = Math.max(0, Math.min(100, backendProgress))
    if (source === 'zip') {
        return Math.round(40 + (clamped * 60) / 100)
    }
    if (source === 'folder-web') {
        return Math.round(45 + (clamped * 55) / 100)
    }
    return Math.max(5, clamped)
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        if (signal.aborted) {
            const err = new Error('Aborted')
            err.name = 'AbortError'
            reject(err)
            return
        }
        const timer = window.setTimeout(() => {
            signal.removeEventListener('abort', onAbort)
            resolve()
        }, ms)
        const onAbort = () => {
            window.clearTimeout(timer)
            const err = new Error('Aborted')
            err.name = 'AbortError'
            reject(err)
        }
        signal.addEventListener('abort', onAbort, { once: true })
    })
}

const AnalysisContext = createContext<AnalysisContextValue | null>(null)

export const AnalysisProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { setCurrentPage } = useNavigation()
    const { setProjectData } = useProjectContext()
    const [state, setState] = useState<AnalysisState>(INITIAL_STATE)

    const isProgressPanelVisibleRef = useRef(false)
    const abortRef = useRef<AbortController | null>(null)
    const activeJobIdRef = useRef<string | null>(null)
    const runIdRef = useRef(0)

    useEffect(() => {
        return () => {
            abortRef.current?.abort()
        }
    }, [])

    const setProgressPanelVisible = useCallback((visible: boolean) => {
        isProgressPanelVisibleRef.current = visible
        setState((prev) =>
            prev.isProgressPanelVisible === visible
                ? prev
                : { ...prev, isProgressPanelVisible: visible },
        )
    }, [])

    const clearError = useCallback(() => {
        setState((prev) => ({
            ...prev,
            errorMessage: null,
            backgroundError: null,
            phase: prev.phase === 'error' ? 'idle' : prev.phase,
        }))
    }, [])

    const dismissBackgroundError = useCallback(() => {
        setState((prev) => ({
            ...prev,
            backgroundError: null,
        }))
    }, [])

    const dismissReadyNotice = useCallback(() => {
        setState((prev) => ({
            ...prev,
            readyProjectName: null,
        }))
    }, [])

    const openReadyAnalysis = useCallback(() => {
        setState((prev) => ({
            ...prev,
            readyProjectName: null,
        }))
        setCurrentPage('dashboard')
    }, [setCurrentPage])

    const cancelAnalysis = useCallback(async () => {
        runIdRef.current += 1
        const jobId = activeJobIdRef.current
        activeJobIdRef.current = null
        abortRef.current?.abort()
        abortRef.current = null

        setState((prev) => ({
            ...INITIAL_STATE,
            isProgressPanelVisible: prev.isProgressPanelVisible,
        }))

        if (jobId) {
            try {
                await cancelAnalysisJob(jobId)
            } catch {
                // Best-effort backend cancellation
            }
        }
    }, [])

    const pollJobUntilDone = useCallback(
        async (
            jobId: string,
            source: AnalysisSourceType,
            label: string,
            signal: AbortSignal,
            runId: number,
        ) => {
            activeJobIdRef.current = jobId
            while (!signal.aborted && runIdRef.current === runId) {
                let status: AnalysisJobStatusDTO
                try {
                    const response = await getAnalysisJobStatus(jobId, signal)
                    status = response.data
                } catch (error) {
                    if (
                        axios.isAxiosError(error) &&
                        error.response?.status === 404
                    ) {
                        throw new Error(
                            'The analysis session expired or the server restarted. Please try again.',
                        )
                    }
                    throw error
                }

                if (signal.aborted || runIdRef.current !== runId) {
                    return
                }

                if (status.status === 'CANCELLED') {
                    activeJobIdRef.current = null
                    setState((prev) => ({
                        ...INITIAL_STATE,
                        isProgressPanelVisible: prev.isProgressPanelVisible,
                    }))
                    return
                }

                if (status.status === 'FAILED') {
                    activeJobIdRef.current = null
                    const message =
                        status.error || 'An unexpected error occurred while analyzing the project.'
                    setState((prev) => ({
                        ...prev,
                        isRunning: false,
                        phase: 'error',
                        source: null,
                        errorMessage: message,
                        backgroundError: isProgressPanelVisibleRef.current ? null : message,
                    }))
                    return
                }

                if (status.status === 'COMPLETED' && status.result) {
                    activeJobIdRef.current = null
                    setProjectData(status.result)
                    const resolvedName = status.result.projectName || label

                    if (!isProgressPanelVisibleRef.current) {
                        setState((prev) => ({
                            ...INITIAL_STATE,
                            isProgressPanelVisible: prev.isProgressPanelVisible,
                            readyProjectName: resolvedName,
                        }))
                        return
                    }

                    setState((prev) => ({
                        ...prev,
                        isRunning: false,
                        phase: 'completed',
                        progress: 100,
                        detail: 'Analysis complete',
                        readyProjectName: null,
                    }))

                    try {
                        await sleep(COMPLETE_REDIRECT_DELAY_MS, signal)
                    } catch {
                        return
                    }
                    if (runIdRef.current !== runId) {
                        return
                    }

                    if (isProgressPanelVisibleRef.current) {
                        setState((prev) => ({
                            ...INITIAL_STATE,
                            isProgressPanelVisible: prev.isProgressPanelVisible,
                        }))
                        setCurrentPage('dashboard')
                    } else {
                        setState((prev) => ({
                            ...INITIAL_STATE,
                            isProgressPanelVisible: prev.isProgressPanelVisible,
                            readyProjectName: resolvedName,
                        }))
                    }
                    return
                }

                const mappedPhase = mapBackendStageToPhase(status.stage)
                const mappedProgress = mapBackendProgress(source, status.progress)
                setState((prev) => ({
                    ...prev,
                    isRunning: true,
                    phase: mappedPhase,
                    progress: Math.max(prev.progress, mappedProgress),
                    detail: status.detail || prev.detail,
                }))

                await sleep(POLL_INTERVAL_MS, signal)
            }
        },
        [setCurrentPage, setProjectData],
    )

    const beginRun = useCallback((source: AnalysisSourceType, label: string, initialPhase: AnalysisPhase, detail: string) => {
        const previousJobId = activeJobIdRef.current
        activeJobIdRef.current = null
        if (previousJobId) {
            void cancelAnalysisJob(previousJobId).catch(() => {})
        }

        abortRef.current?.abort()
        const controller = new AbortController()
        abortRef.current = controller
        const runId = ++runIdRef.current

        setState((prev) => ({
            ...prev,
            isRunning: true,
            phase: initialPhase,
            source,
            label,
            progress: 2,
            detail,
            errorMessage: null,
            backgroundError: null,
            readyProjectName: null,
        }))

        return { controller, runId }
    }, [])

    const handleRunError = useCallback((error: unknown, runId: number) => {
        if (runIdRef.current !== runId || isRequestCanceled(error)) {
            return
        }
        activeJobIdRef.current = null
        console.error('Project analysis error:', error)
        const message =
            error instanceof Error && !axios.isAxiosError(error) && error.message
                ? error.message
                : extractApiErrorMessage(error)
        setState((prev) => ({
            ...prev,
            isRunning: false,
            phase: 'error',
            source: null,
            errorMessage: message,
            backgroundError: isProgressPanelVisibleRef.current ? null : message,
        }))
    }, [])

    const startUploadAnalysis = useCallback(
        async (file: File) => {
            const { controller, runId } = beginRun('zip', file.name, 'uploading', `Uploading ${file.name}...`)
            try {
                const { data } = await startProjectUploadJob(file, {
                    signal: controller.signal,
                    onUploadProgress: ({ loaded, total, percent }) => {
                        if (runIdRef.current !== runId) return
                        const scaled = Math.round((percent * 40) / 100)
                        const detail = total
                            ? `Uploading ${formatBytesMb(loaded)} / ${formatBytesMb(total)}`
                            : `Uploading archive (${percent}%)...`
                        setState((prev) => ({
                            ...prev,
                            phase: 'uploading',
                            progress: Math.max(prev.progress, scaled),
                            detail,
                        }))
                    },
                })
                await pollJobUntilDone(data.jobId, 'zip', file.name, controller.signal, runId)
            } catch (error) {
                handleRunError(error, runId)
            }
        },
        [beginRun, handleRunError, pollJobUntilDone],
    )

    const startWebFolderAnalysis = useCallback(
        async (selection: FilteredFolderSelection) => {
            const { controller, runId } = beginRun(
                'folder-web',
                selection.folderName,
                'packaging',
                `Packaging ${selection.analyzableFiles.length} source files...`,
            )
            try {
                const zipFile = await zipFolderFiles(selection.folderName, selection.analyzableFiles, {
                    signal: controller.signal,
                    onProgress: (processed, total) => {
                        if (runIdRef.current !== runId) return
                        const scaled = Math.max(2, Math.round((processed / Math.max(1, total)) * 20))
                        setState((prev) => ({
                            ...prev,
                            phase: 'packaging',
                            progress: Math.max(prev.progress, scaled),
                            detail: `Reading files (${processed} / ${total})...`,
                        }))
                    },
                })

                if (controller.signal.aborted || runIdRef.current !== runId) return

                setState((prev) => ({
                    ...prev,
                    phase: 'uploading',
                    progress: Math.max(prev.progress, 20),
                    detail: `Uploading ${zipFile.name}...`,
                }))

                const { data } = await startProjectUploadJob(zipFile, {
                    signal: controller.signal,
                    onUploadProgress: ({ loaded, total, percent }) => {
                        if (runIdRef.current !== runId) return
                        const scaled = 20 + Math.round((percent * 25) / 100)
                        const detail = total
                            ? `Uploading ${formatBytesMb(loaded)} / ${formatBytesMb(total)}`
                            : `Uploading folder archive (${percent}%)...`
                        setState((prev) => ({
                            ...prev,
                            phase: 'uploading',
                            progress: Math.max(prev.progress, scaled),
                            detail,
                        }))
                    },
                })
                await pollJobUntilDone(data.jobId, 'folder-web', selection.folderName, controller.signal, runId)
            } catch (error) {
                handleRunError(error, runId)
            }
        },
        [beginRun, handleRunError, pollJobUntilDone],
    )

    const startDesktopFolderAnalysis = useCallback(
        async (folderPath: string) => {
            const folderName = folderPath.replace(/[/\\]+$/, '').split(/[/\\]/).pop() || folderPath
            const { controller, runId } = beginRun(
                'folder-desktop',
                folderName,
                'scanning',
                'Scanning local project folder...',
            )
            try {
                const { data } = await startLocalProjectJob(folderPath, controller.signal)
                await pollJobUntilDone(data.jobId, 'folder-desktop', folderName, controller.signal, runId)
            } catch (error) {
                handleRunError(error, runId)
            }
        },
        [beginRun, handleRunError, pollJobUntilDone],
    )

    const startGitHubAnalysis = useCallback(
        async (repoUrl: string) => {
            const label = repoUrl.replace(/^(https?:\/\/)?(www\.)?github\.com\//, '').replace(/\/$/, '')
            const { controller, runId } = beginRun(
                'github',
                label || repoUrl,
                'downloading',
                'Connecting to GitHub...',
            )
            try {
                const { data } = await startGitHubRepoJob(repoUrl, controller.signal)
                await pollJobUntilDone(data.jobId, 'github', label || repoUrl, controller.signal, runId)
            } catch (error) {
                handleRunError(error, runId)
            }
        },
        [beginRun, handleRunError, pollJobUntilDone],
    )

    return (
        <AnalysisContext.Provider
            value={{
                ...state,
                startUploadAnalysis,
                startWebFolderAnalysis,
                startDesktopFolderAnalysis,
                startGitHubAnalysis,
                cancelAnalysis,
                clearError,
                dismissBackgroundError,
                openReadyAnalysis,
                dismissReadyNotice,
                setProgressPanelVisible,
            }}
        >
            {children}
        </AnalysisContext.Provider>
    )
}

export function useAnalysisContext(): AnalysisContextValue {
    const context = useContext(AnalysisContext)
    if (!context) {
        throw new Error('useAnalysisContext must be used within an AnalysisProvider')
    }
    return context
}
