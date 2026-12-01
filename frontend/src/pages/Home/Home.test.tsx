import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeProjectDTO } from '../../test/fixtures'
import InfoCard from './components/InfoCard'

const { mockSetCurrentPage, mockOpenClassInDashboard, mockSelectSavedProject, mockProjectState } = vi.hoisted(() => ({
  mockSetCurrentPage: vi.fn(),
  mockOpenClassInDashboard: vi.fn(),
  mockSelectSavedProject: vi.fn(),
  mockProjectState: {
    projectData: null as ReturnType<typeof makeProjectDTO> | null,
    savedProjects: [] as Array<{ id: string; name: string; classCount: number; savedAt: number; isSample?: boolean }>,
    activeProjectId: null as string | null,
  },
}))

vi.mock('../../context/NavigationContext', () => ({
  useNavigation: () => ({
    setCurrentPage: mockSetCurrentPage,
    openClassInDashboard: mockOpenClassInDashboard,
  }),
}))

vi.mock('../../context/ProjectContext', () => ({
  useProjectContext: () => ({
    ...mockProjectState,
    selectSavedProject: mockSelectSavedProject,
  }),
}))

import Home from './index'

describe('Home page & InfoCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockProjectState.projectData = null
    mockProjectState.savedProjects = []
    mockProjectState.activeProjectId = null
  })

  it('renders empty state and navigates to dashboard, load, metrics and instructions', async () => {
    const user = userEvent.setup()
    render(<Home />)

    expect(screen.getByText('Architecture Evaluator')).toBeInTheDocument()
    expect(screen.getByText(/No projects analyzed yet/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Open 3D/i }))
    expect(mockSetCurrentPage).toHaveBeenCalledWith('dashboard')

    await user.click(screen.getByRole('button', { name: /New Analysis|Run Locally/i }))
    expect(mockSetCurrentPage).toHaveBeenCalledWith('load')

    await user.click(screen.getByRole('button', { name: 'Metrics' }))
    expect(mockSetCurrentPage).toHaveBeenCalledWith('metrics')

    await user.click(screen.getByRole('button', { name: /Documentation & Visual Guide/i }))
    expect(mockSetCurrentPage).toHaveBeenCalledWith('instructions')

    await user.click(screen.getByRole('button', { name: /Manage all/i }))
    expect(mockSetCurrentPage).toHaveBeenCalledWith('load')

    await user.click(screen.getByRole('button', { name: /Load a Spring Boot repository/i }))
    expect(mockSetCurrentPage).toHaveBeenCalledWith('load')
  })

  it('renders saved workspaces and active snapshot with hotspot jump', async () => {
    const user = userEvent.setup()
    mockProjectState.projectData = makeProjectDTO()
    mockProjectState.activeProjectId = 'p-1'
    mockProjectState.savedProjects = [
      { id: 'p-1', name: 'Acme Shop', classCount: 7, savedAt: 1000, isSample: true },
    ]
    mockSelectSavedProject.mockResolvedValueOnce(undefined)

    render(<Home />)
    expect(screen.getByText('7 classes')).toBeInTheDocument()
    expect(screen.getByText('Highest Complexity')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Acme Shop/i }))
    expect(mockSelectSavedProject).toHaveBeenCalledWith('p-1')
    expect(mockSetCurrentPage).toHaveBeenCalledWith('dashboard')

    await user.click(screen.getByRole('button', { name: /CC /i }))
    expect(mockOpenClassInDashboard).toHaveBeenCalled()
  })

  it('renders InfoCard with technology badges', () => {
    render(<InfoCard />)
    expect(screen.getByText('Automatic Architecture Evaluation')).toBeInTheDocument()
    expect(screen.getByText('Java 21 AST')).toBeInTheDocument()
  })
})
