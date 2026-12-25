import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeProjectDTO } from '../../test/fixtures'

const {
  mockSetCurrentPage,
  mockSetProjectData,
  mockSelectSavedProject,
  mockRemoveSavedProject,
  mockStartUploadJob,
  mockStartGitHubJob,
  mockGetJobStatus,
  mockCancelJob,
  mockProjectState,
} = vi.hoisted(() => ({
  mockSetCurrentPage: vi.fn(),
  mockSetProjectData: vi.fn(),
  mockSelectSavedProject: vi.fn(),
  mockRemoveSavedProject: vi.fn(),
  mockStartUploadJob: vi.fn(),
  mockStartGitHubJob: vi.fn(),
  mockGetJobStatus: vi.fn(),
  mockCancelJob: vi.fn(),
  mockProjectState: {
    savedProjects: [] as Array<{ id: string; name: string; classCount: number; savedAt: number; isSample?: boolean }>,
    activeProjectId: null as string | null,
  },
}))

vi.mock('../../context/NavigationContext', () => ({
  useNavigation: () => ({ currentPage: 'load', setCurrentPage: mockSetCurrentPage }),
}))

vi.mock('../../context/ProjectContext', () => ({
  useProjectContext: () => ({
    ...mockProjectState,
    setProjectData: mockSetProjectData,
    selectSavedProject: mockSelectSavedProject,
    removeSavedProject: mockRemoveSavedProject,
  }),
}))

vi.mock('../../services/api', () => ({
  startProjectUploadJob: mockStartUploadJob,
  startGitHubRepoJob: mockStartGitHubJob,
  startLocalProjectJob: vi.fn(),
  getAnalysisJobStatus: mockGetJobStatus,
  cancelAnalysisJob: mockCancelJob,
  extractApiErrorMessage: () => 'API Error',
  isRequestCanceled: () => false,
}))

import { AnalysisProvider } from '../../context/AnalysisContext'
import ProjectLoad from './index'

function renderProjectLoad() {
  return render(
    <AnalysisProvider>
      <ProjectLoad />
    </AnalysisProvider>,
  )
}

describe('ProjectLoad page & forms', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockProjectState.savedProjects = []
    mockProjectState.activeProjectId = null
  })

  it('validates and submits UploadForm and GitHubForm', async () => {
    const user = userEvent.setup()
    mockStartUploadJob.mockResolvedValueOnce({ data: { jobId: 'job-upload-1' } })
    mockStartGitHubJob.mockResolvedValueOnce({ data: { jobId: 'job-gh-1' } })
    mockGetJobStatus
      .mockResolvedValueOnce({
        data: {
          jobId: 'job-upload-1',
          status: 'COMPLETED',
          stage: 'COMPLETED',
          progress: 100,
          detail: 'Analysis complete',
          result: makeProjectDTO(),
        },
      })
      .mockResolvedValueOnce({
        data: {
          jobId: 'job-gh-1',
          status: 'COMPLETED',
          stage: 'COMPLETED',
          progress: 100,
          detail: 'Analysis complete',
          result: makeProjectDTO(),
        },
      })

    renderProjectLoad()
    expect(screen.getByText('No saved workspaces')).toBeInTheDocument()

    // UploadForm: invalid extension
    const fileInput = screen.getByLabelText(/Project archive \(\.zip or \.tar\)/i)
    const badFile = new File(['abc'], 'notes.txt', { type: 'text/plain' })
    fireEvent.change(fileInput, { target: { files: [badFile] } })
    expect(screen.getByRole('alert')).toHaveTextContent(/Unsupported archive format/i)

    // UploadForm: oversized file
    const hugeFile = new File(['x'], 'huge.zip', { type: 'application/zip' })
    Object.defineProperty(hugeFile, 'size', { value: 160 * 1024 * 1024 })
    fireEvent.change(fileInput, { target: { files: [hugeFile] } })
    expect(screen.getByRole('alert')).toHaveTextContent(/150 MB limit/i)

    // UploadForm: empty selection
    fireEvent.change(fileInput, { target: { files: [] } })

    // UploadForm: valid zip
    const goodFile = new File(['zip'], 'app.zip', { type: 'application/zip' })
    fireEvent.change(fileInput, { target: { files: [goodFile] } })
    await user.click(screen.getByRole('button', { name: 'Analyze project' }))
    await waitFor(() => expect(mockStartUploadJob).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(mockSetProjectData).toHaveBeenCalledTimes(1))

    // Wait for completion transition back to idle
    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument())

    // Switch to GitHub tab
    await user.click(screen.getByLabelText(/Get from GitHub/i))
    const repoInput = screen.getByLabelText(/GitHub repository URL/i)

    await user.type(repoInput, 'not-a-github-url')
    await user.click(screen.getByRole('button', { name: 'Clone and Analyze' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/valid GitHub repository URL/i)

    await user.clear(repoInput)
    await user.type(repoInput, 'https://github.com/Opsord/architecture-evaluator')
    await user.click(screen.getByRole('button', { name: 'Clone and Analyze' }))
    await waitFor(() => expect(mockStartGitHubJob).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(mockSetProjectData).toHaveBeenCalledTimes(2))

    // Switch back to zip tab & toggle New Analysis panel
    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument())
    await user.click(screen.getByLabelText(/Upload project archive/i))
    await user.click(screen.getByRole('button', { name: /New Analysis|Run Locally/i }))
  })

  it('lists saved workspaces, opens in 3D/Metrics and removes a workspace', async () => {
    const user = userEvent.setup()
    mockProjectState.savedProjects = [
      { id: 'p1', name: 'Project One', classCount: 10, savedAt: Date.now(), isSample: true },
      { id: 'p2', name: 'Project Two', classCount: 5, savedAt: Date.now() - 1000 },
    ]
    mockProjectState.activeProjectId = 'p1'
    mockSelectSavedProject.mockResolvedValue(undefined)
    mockRemoveSavedProject.mockResolvedValue(undefined)

    renderProjectLoad()
    expect(screen.getByText('Project One')).toBeInTheDocument()
    expect(screen.getByText('Project Two')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: '3D Scene' })[0])
    expect(mockSelectSavedProject).toHaveBeenCalledWith('p1')
    expect(mockSetCurrentPage).toHaveBeenCalledWith('dashboard')

    await user.click(screen.getAllByRole('button', { name: 'Metrics' })[1])
    expect(mockSelectSavedProject).toHaveBeenCalledWith('p2')
    expect(mockSetCurrentPage).toHaveBeenCalledWith('metrics')

    await user.click(screen.getByRole('button', { name: 'Remove Project Two' }))
    expect(mockRemoveSavedProject).toHaveBeenCalledWith('p2')
  })

  it('keeps FolderForm file input mounted (hidden) while analysis progress panel is active', async () => {
    const user = userEvent.setup()
    mockStartUploadJob.mockResolvedValueOnce({ data: { jobId: 'job-folder-1' } })
    mockGetJobStatus.mockResolvedValue({
      data: {
        jobId: 'job-folder-1',
        status: 'RUNNING',
        stage: 'SCANNING',
        progress: 30,
        detail: 'Scanning project...',
      },
    })
    mockCancelJob.mockResolvedValueOnce(undefined)

    const { container } = renderProjectLoad()

    await user.click(screen.getByLabelText(/Local folder/i))
    const folderInput = container.querySelector('#project-folder-input') as HTMLInputElement
    expect(folderInput).not.toBeNull()

    const sourceFile = new File(['export const a = 1;'], 'index.ts', { type: 'text/plain' })
    Object.defineProperty(sourceFile, 'webkitRelativePath', {
      value: 'my-folder/src/index.ts',
      configurable: true,
    })

    fireEvent.change(folderInput, { target: { files: [sourceFile] } })
    await user.click(screen.getByRole('button', { name: 'Analyze folder' }))

    expect(await screen.findByRole('progressbar')).toBeInTheDocument()
    // The input remains in the DOM (hidden) so Chromium keeps disk file handles valid
    expect(container.querySelector('#project-folder-input')).toBe(folderInput)
    expect(folderInput.closest('[hidden]')).not.toBeNull()

    await user.click(screen.getByRole('button', { name: /Cancel/i }))
    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument())
    expect(folderInput.closest('[hidden]')).toBeNull()
  })

  it('clears an active API error when switching tabs', async () => {
    const user = userEvent.setup()
    mockStartGitHubJob.mockRejectedValueOnce(new Error('Repository not found'))

    renderProjectLoad()

    await user.click(screen.getByLabelText(/Get from GitHub/i))
    const repoInput = screen.getByLabelText(/GitHub repository URL/i)
    await user.type(repoInput, 'https://github.com/Opsord/missing-repo')
    await user.click(screen.getByRole('button', { name: 'Clone and Analyze' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Repository not found/i)

    await user.click(screen.getByLabelText(/Upload project archive/i))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
