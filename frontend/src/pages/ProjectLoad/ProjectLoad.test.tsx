import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeProjectDTO } from '../../test/fixtures'

const {
  mockSetCurrentPage,
  mockSetProjectData,
  mockSelectSavedProject,
  mockRemoveSavedProject,
  mockAnalyzeUpload,
  mockAnalyzeGitHub,
  mockProjectState,
} = vi.hoisted(() => ({
  mockSetCurrentPage: vi.fn(),
  mockSetProjectData: vi.fn(),
  mockSelectSavedProject: vi.fn(),
  mockRemoveSavedProject: vi.fn(),
  mockAnalyzeUpload: vi.fn(),
  mockAnalyzeGitHub: vi.fn(),
  mockProjectState: {
    savedProjects: [] as Array<{ id: string; name: string; classCount: number; savedAt: number; isSample?: boolean }>,
    activeProjectId: null as string | null,
  },
}))

vi.mock('../../context/NavigationContext', () => ({
  useNavigation: () => ({ setCurrentPage: mockSetCurrentPage }),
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
  analyzeProjectUpload: mockAnalyzeUpload,
  analyzeGitHubRepo: mockAnalyzeGitHub,
  extractApiErrorMessage: () => 'API Error',
  isRequestCanceled: () => false,
}))

import ProjectLoad from './index'

describe('ProjectLoad page & forms', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockProjectState.savedProjects = []
    mockProjectState.activeProjectId = null
  })

  it('validates and submits UploadForm and GitHubForm', async () => {
    const user = userEvent.setup()
    mockAnalyzeUpload.mockResolvedValueOnce({ data: makeProjectDTO() })
    mockAnalyzeGitHub.mockResolvedValueOnce({ data: makeProjectDTO() })

    render(<ProjectLoad />)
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
    await waitFor(() => expect(mockAnalyzeUpload).toHaveBeenCalledTimes(1))

    // Switch to GitHub tab
    await user.click(screen.getByLabelText(/Get from GitHub/i))
    const repoInput = screen.getByLabelText(/GitHub repository URL/i)

    await user.type(repoInput, 'not-a-github-url')
    await user.click(screen.getByRole('button', { name: 'Clone and Analyze' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/valid GitHub repository URL/i)

    await user.clear(repoInput)
    await user.type(repoInput, 'https://github.com/Opsord/architecture-evaluator')
    await user.click(screen.getByRole('button', { name: 'Clone and Analyze' }))
    await waitFor(() => expect(mockAnalyzeGitHub).toHaveBeenCalledTimes(1))

    // Switch back to zip tab & toggle New Analysis panel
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

    render(<ProjectLoad />)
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
})
