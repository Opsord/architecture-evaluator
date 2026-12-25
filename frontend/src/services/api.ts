import axios from 'axios'
import type { ProjectAnalysisDTO } from '../types/ProjectAnalysisInstance.ts'
import { isDesktopRuntime } from './desktopRuntime.ts'

const api = axios.create({
    baseURL: '/api/orchestrator',
    timeout: 180_000,
    headers: {
        'Accept': 'application/json',
    },
})

export function configureDesktopApi(url: string, token: string): void {
    api.defaults.baseURL = url
    api.defaults.headers.common['X-Archev-Token'] = token
}

export const analyzeProjectUpload = (
    file: File,
    signal?: AbortSignal,
): Promise<{ data: ProjectAnalysisDTO }> => {
    const formData = new FormData()
    formData.append('project', file)

    return api.post('/analyze-upload', formData, {
        signal,
    })
}

export const analyzeGitHubRepo = (
    repoUrl: string,
    signal?: AbortSignal,
): Promise<{ data: ProjectAnalysisDTO }> =>
    api.post('/analyze-github', null, {
        params: { repoUrl },
        signal,
    })

export const analyzeLocalProject = (
    projectPath: string,
    signal?: AbortSignal,
): Promise<{ data: ProjectAnalysisDTO }> =>
    api.post('/analyze', null, {
        params: { projectPath },
        signal,
    })

export type AnalysisJobStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED'

export type AnalysisJobStage =
    | 'QUEUED'
    | 'DOWNLOADING'
    | 'EXTRACTING'
    | 'SCANNING'
    | 'ANALYZING'
    | 'COMPLETED'
    | 'FAILED'
    | 'CANCELLED'

export interface AnalysisJobStatusDTO {
    jobId: string
    status: AnalysisJobStatus
    stage: AnalysisJobStage
    progress: number
    detail: string
    result?: ProjectAnalysisDTO | null
    error?: string | null
}

export interface UploadProgressInfo {
    loaded: number
    total?: number
    percent: number
}

export const startProjectUploadJob = (
    file: File,
    options?: {
        signal?: AbortSignal
        onUploadProgress?: (info: UploadProgressInfo) => void
    },
): Promise<{ data: { jobId: string } }> => {
    const formData = new FormData()
    formData.append('project', file)

    return api.post('/jobs/analyze-upload', formData, {
        signal: options?.signal,
        onUploadProgress: (event) => {
            const total = event.total ?? file.size
            const percent = total > 0 ? Math.min(100, Math.round((event.loaded / total) * 100)) : 0
            options?.onUploadProgress?.({
                loaded: event.loaded,
                total,
                percent,
            })
        },
    })
}

export const startGitHubRepoJob = (
    repoUrl: string,
    signal?: AbortSignal,
): Promise<{ data: { jobId: string } }> =>
    api.post('/jobs/analyze-github', null, {
        params: { repoUrl },
        signal,
    })

export const startLocalProjectJob = (
    projectPath: string,
    signal?: AbortSignal,
): Promise<{ data: { jobId: string } }> =>
    api.post('/jobs/analyze', null, {
        params: { projectPath },
        signal,
    })

const SAFE_JOB_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/

function assertSafeJobId(jobId: string): string {
    if (!SAFE_JOB_ID_PATTERN.test(jobId)) {
        throw new Error('Invalid analysis job ID.')
    }
    return jobId
}

export const getAnalysisJobStatus = (
    jobId: string,
    signal?: AbortSignal,
): Promise<{ data: AnalysisJobStatusDTO }> =>
    api.get(`/jobs/${assertSafeJobId(jobId)}`, { signal })

export const cancelAnalysisJob = async (jobId: string): Promise<void> => {
    await api.delete(`/jobs/${assertSafeJobId(jobId)}`)
}

export function isRequestCanceled(error: unknown): boolean {
    return (
        axios.isCancel(error) ||
        (error instanceof Error && error.name === 'AbortError') ||
        (typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            (error as { code?: string }).code === 'ERR_CANCELED')
    )
}

export function extractApiErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
        if (error.code === 'ECONNABORTED') {
            return 'The analysis request timed out. Please try a smaller project or retry later.'
        }

        const data = error.response?.data
        if (typeof data === 'object' && data !== null) {
            const problem = data as { detail?: unknown; title?: unknown; message?: unknown }
            if (typeof problem.detail === 'string' && problem.detail.trim().length > 0) {
                return problem.detail
            }
            if (typeof problem.title === 'string' && problem.title.trim().length > 0) {
                return problem.title
            }
            if (typeof problem.message === 'string' && problem.message.trim().length > 0) {
                return problem.message
            }
        }

        const status = error.response?.status
        if (status === 413) {
            return 'The uploaded archive exceeds the maximum allowed size of 150 MB.'
        }
        if (status === 404) {
            return 'The requested repository or resource could not be found.'
        }
        if (status === 502 || status === 503 || status === 504) {
            return 'The analysis service is temporarily unavailable or timed out. Please try again.'
        }
        if (!error.response) {
            if (isDesktopRuntime()) {
                return 'The local analysis engine is not responding. Try restarting the application.'
            }
            return 'Unable to reach the analysis server. Please check your connection and try again.'
        }
    }

    return 'An unexpected error occurred while analyzing the project.'
}
