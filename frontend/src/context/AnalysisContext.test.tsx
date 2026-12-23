import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeProjectDTO } from '../test/fixtures'

const {
    mockSetCurrentPage,
    mockSetProjectData,
    mockStartUploadJob,
    mockStartGitHubJob,
    mockGetJobStatus,
    mockCancelJob,
} = vi.hoisted(() => ({
    mockSetCurrentPage: vi.fn(),
    mockSetProjectData: vi.fn(),
    mockStartUploadJob: vi.fn(),
    mockStartGitHubJob: vi.fn(),
    mockGetJobStatus: vi.fn(),
    mockCancelJob: vi.fn(),
}))

vi.mock('./NavigationContext', () => ({
    useNavigation: () => ({ currentPage: 'metrics', setCurrentPage: mockSetCurrentPage }),
}))

vi.mock('./ProjectContext', () => ({
    useProjectContext: () => ({ setProjectData: mockSetProjectData }),
}))

vi.mock('../services/api', () => ({
    startProjectUploadJob: mockStartUploadJob,
    startGitHubRepoJob: mockStartGitHubJob,
    startLocalProjectJob: vi.fn(),
    getAnalysisJobStatus: mockGetJobStatus,
    cancelAnalysisJob: mockCancelJob,
    extractApiErrorMessage: () => 'Network error',
    isRequestCanceled: (err: unknown) => err instanceof Error && err.name === 'AbortError',
}))

import { AnalysisProvider, useAnalysisContext } from './AnalysisContext'
import GlobalAnalysisBanner from '../components/GlobalAnalysisBanner'

function TriggerHarness() {
    const { startGitHubAnalysis, cancelAnalysis } = useAnalysisContext()
    return (
        <div>
            <button type="button" onClick={() => void startGitHubAnalysis('https://github.com/org/repo')}>
                Start GH
            </button>
            <button type="button" onClick={() => void cancelAnalysis()}>
                Manual Cancel
            </button>
        </div>
    )
}

describe('AnalysisContext & GlobalAnalysisBanner', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('shows global ready banner when background analysis completes and opens dashboard on click', async () => {
        const user = userEvent.setup()
        const dto = makeProjectDTO()
        dto.projectName = 'my-service'

        mockStartGitHubJob.mockResolvedValueOnce({ data: { jobId: 'job-bg-1' } })
        mockGetJobStatus.mockResolvedValueOnce({
            data: {
                jobId: 'job-bg-1',
                status: 'COMPLETED',
                stage: 'COMPLETED',
                progress: 100,
                detail: 'Analysis complete',
                result: dto,
            },
        })

        render(
            <AnalysisProvider>
                <TriggerHarness />
                <GlobalAnalysisBanner />
            </AnalysisProvider>,
        )

        await user.click(screen.getByRole('button', { name: 'Start GH' }))

        expect(await screen.findByText(/Analysis ready · my-service/i)).toBeInTheDocument()
        expect(mockSetProjectData).toHaveBeenCalledWith(dto)
        expect(mockSetCurrentPage).not.toHaveBeenCalled()

        await user.click(screen.getByRole('button', { name: /Open/i }))
        expect(mockSetCurrentPage).toHaveBeenCalledWith('dashboard')
    })

    it('shows global error alert when background analysis fails', async () => {
        const user = userEvent.setup()
        mockStartGitHubJob.mockResolvedValueOnce({ data: { jobId: 'job-fail-1' } })
        mockGetJobStatus.mockResolvedValueOnce({
            data: {
                jobId: 'job-fail-1',
                status: 'FAILED',
                stage: 'FAILED',
                progress: 35,
                detail: 'Failed',
                error: 'Repository is private',
            },
        })

        render(
            <AnalysisProvider>
                <TriggerHarness />
                <GlobalAnalysisBanner />
            </AnalysisProvider>,
        )

        await user.click(screen.getByRole('button', { name: 'Start GH' }))

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent(/Analysis failed/i)
        expect(alert).toHaveTextContent(/Repository is private/i)

        await user.click(screen.getByRole('button', { name: 'Dismiss error' }))
        await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    })

    it('cancels running background job via GlobalAnalysisBanner', async () => {
        const user = userEvent.setup()
        mockStartGitHubJob.mockResolvedValueOnce({ data: { jobId: 'job-cancel-1' } })
        mockGetJobStatus.mockResolvedValue({
            data: {
                jobId: 'job-cancel-1',
                status: 'RUNNING',
                stage: 'ANALYZING',
                progress: 60,
                detail: 'Analyzing backend...',
            },
        })
        mockCancelJob.mockResolvedValueOnce(undefined)

        render(
            <AnalysisProvider>
                <TriggerHarness />
                <GlobalAnalysisBanner />
            </AnalysisProvider>,
        )

        await user.click(screen.getByRole('button', { name: 'Start GH' }))

        expect(await screen.findByText(/Analyzing backend.../i)).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Cancel analysis' }))

        await waitFor(() => expect(mockCancelJob).toHaveBeenCalledWith('job-cancel-1'))
        expect(screen.queryByText(/Analyzing backend.../i)).not.toBeInTheDocument()
    })
})
