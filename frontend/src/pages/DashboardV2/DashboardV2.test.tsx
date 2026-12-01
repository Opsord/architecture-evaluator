import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeProjectDTO } from '../../test/fixtures'

const {
  mockSetCurrentPage,
  mockClearFocusedClassId,
  mockSelectSavedProject,
  mockRemoveSavedProject,
  mockRetryLoadInitialData,
  mockProjectState,
  mockNavState,
} = vi.hoisted(() => ({
  mockSetCurrentPage: vi.fn(),
  mockClearFocusedClassId: vi.fn(),
  mockSelectSavedProject: vi.fn(),
  mockRemoveSavedProject: vi.fn(),
  mockRetryLoadInitialData: vi.fn(),
  mockProjectState: {
    projectData: null as ReturnType<typeof makeProjectDTO> | null,
    activeProjectId: 'p1' as string | null,
    savedProjects: [{ id: 'p1', name: 'Acme Shop', classCount: 7, savedAt: 1000, isSample: true }],
    isLoadingInitialData: false,
    initialDataError: null as string | null,
  },
  mockNavState: {
    focusedClassId: null as string | null,
  },
}))

vi.mock('../../context/NavigationContext', () => ({
  useNavigation: () => ({
    setCurrentPage: mockSetCurrentPage,
    focusedClassId: mockNavState.focusedClassId,
    clearFocusedClassId: mockClearFocusedClassId,
  }),
}))

vi.mock('../../context/ProjectContext', () => ({
  useProjectContext: () => ({
    ...mockProjectState,
    selectSavedProject: mockSelectSavedProject,
    removeSavedProject: mockRemoveSavedProject,
    retryLoadInitialData: mockRetryLoadInitialData,
  }),
}))

vi.mock('@react-three/fiber', () => {
  const mockThreeState = {
    camera: {
      position: { set: vi.fn(), copy: vi.fn() },
      lookAt: vi.fn(),
      updateProjectionMatrix: vi.fn(),
      fov: 45,
      far: 1000,
    },
    gl: { domElement: document.createElement('canvas') },
    size: { width: 1024, height: 768 },
    invalidate: vi.fn(),
  }
  return {
    Canvas: ({ children }: { children?: React.ReactNode }) => <div data-testid="r3f-canvas">{children}</div>,
    useFrame: vi.fn(),
    useThree: (selector?: (s: typeof mockThreeState) => unknown) =>
      selector ? selector(mockThreeState) : mockThreeState,
  }
})

vi.mock('@react-three/drei', () => ({
  OrbitControls: () => <div data-testid="orbit-controls" />,
  Html: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Text: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Line: () => <div data-testid="drei-line" />,
  Edges: () => <div data-testid="drei-edges" />,
  Billboard: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}))

import DashboardV2 from './index'

describe('DashboardV2 & 3D scene integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockProjectState.projectData = null
    mockProjectState.isLoadingInitialData = false
    mockProjectState.initialDataError = null
    mockNavState.focusedClassId = null
  })

  it('renders loading, error and empty project states', async () => {
    const user = userEvent.setup()

    mockProjectState.isLoadingInitialData = true
    const { rerender } = render(<DashboardV2 />)
    expect(screen.getByText(/Loading/i)).toBeInTheDocument()

    mockProjectState.isLoadingInitialData = false
    mockProjectState.initialDataError = 'Failed to load sample'
    rerender(<DashboardV2 />)
    expect(screen.getByText('Failed to load sample')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Retry/i }))
    expect(mockRetryLoadInitialData).toHaveBeenCalledTimes(1)

    mockProjectState.initialDataError = null
    rerender(<DashboardV2 />)
    expect(screen.getByText(/No project/i)).toBeInTheDocument()
  })

  it('renders 3D scene, switches layouts, opens search modal (Ctrl+K), legend and tips', async () => {
    const user = userEvent.setup()
    mockProjectState.projectData = makeProjectDTO()

    render(<DashboardV2 />)
    expect(screen.getByTestId('r3f-canvas')).toBeInTheDocument()

    // Switch layout modes via LayoutModeSwitcher
    await user.click(screen.getByRole('button', { name: /Flow/i }))
    await user.click(screen.getByRole('button', { name: /Hexagonal/i }))
    await user.click(screen.getByRole('button', { name: /Code City/i }))
    await user.click(screen.getByRole('button', { name: 'Layers' }))

    // Open ClassSearchModal via toolbar Search button, close via Escape
    await user.click(screen.getByRole('button', { name: /Search/i }))
    fireEvent.keyDown(window, { key: 'Escape' })

    // Open ClassSearchModal via Ctrl+K, use arrow keys and select a class
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const searchInput = await screen.findByPlaceholderText(/Search/i)
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' })
    fireEvent.keyDown(searchInput, { key: 'ArrowUp' })
    await user.type(searchInput, 'OrderService')
    fireEvent.keyDown(searchInput, { key: 'Enter' })

    // ProcessedClassInfoCard should show selected class details
    await waitFor(() => expect(screen.getAllByText('OrderService').length).toBeGreaterThan(0))

    // Reset camera button
    await user.click(screen.getByRole('button', { name: /Reset camera/i }))

    // Open ProjectSwitcherPill and click Analyze new
    await user.click(screen.getByRole('button', { name: /Acme Shop/i }))
    await user.click(screen.getByRole('button', { name: /Analyze|New|Projects/i }))
    expect(mockSetCurrentPage).toHaveBeenCalledWith('load')

    // Toggle Legend and close via its close button
    const legendBtn = screen.getByRole('button', { name: /Legend/i })
    await user.click(legendBtn)
    const closeBtns = screen.queryAllByRole('button', { name: /Close/i })
    for (const btn of closeBtns) {
      await user.click(btn)
    }

    // Toggle Tips panel
    const tipsBtn = screen.getByRole('button', { name: /Controls|Tips|Help/i })
    await user.click(tipsBtn)

    // Escape closes bottom panel, then deselects cube
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.keyDown(window, { key: 'Escape' })
  })

  it('auto-selects focusedClassId from navigation context', async () => {
    mockProjectState.projectData = makeProjectDTO()
    mockNavState.focusedClassId = 'OrderService'

    render(<DashboardV2 />)
    await waitFor(() => expect(mockClearFocusedClassId).toHaveBeenCalled())
  })
})
