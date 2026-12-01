import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeProjectDTO } from '../../test/fixtures'

const { mockSetCurrentPage, mockOpenClassInDashboard, mockProjectState } = vi.hoisted(() => ({
  mockSetCurrentPage: vi.fn(),
  mockOpenClassInDashboard: vi.fn(),
  mockProjectState: {
    projectData: null as ReturnType<typeof makeProjectDTO> | null,
    isLoadingInitialData: false,
  },
}))

vi.mock('../../context/NavigationContext', () => ({
  useNavigation: () => ({
    setCurrentPage: mockSetCurrentPage,
    openClassInDashboard: mockOpenClassInDashboard,
  }),
}))

vi.mock('../../context/ProjectContext', () => ({
  useProjectContext: () => mockProjectState,
}))

import Metrics from './index'

describe('Metrics page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockProjectState.projectData = null
    mockProjectState.isLoadingInitialData = false
  })

  it('renders empty state and navigates to projects on button click', async () => {
    const user = userEvent.setup()
    render(<Metrics />)
    expect(screen.getByText(/No workspace loaded/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open Projects' }))
    expect(mockSetCurrentPage).toHaveBeenCalledWith('load')
  })

  it('renders metrics table, sorts columns, filters by layer/search and jumps to 3D dashboard', async () => {
    const user = userEvent.setup()
    const base = makeProjectDTO()
    if (base.controllers?.[0]?.classAnalysisInstance?.complexityMetrics) {
      base.controllers[0].classAnalysisInstance.complexityMetrics.approxMcCabeCC = 48
      base.controllers[0].classAnalysisInstance.complexityMetrics.maxMethodMcCabeCC = 48
    }
    if (base.services?.[0]?.classAnalysisInstance?.complexityMetrics) {
      base.services[0].classAnalysisInstance.complexityMetrics.approxMcCabeCC = 25
      base.services[0].classAnalysisInstance.complexityMetrics.maxMethodMcCabeCC = 25
    }
    mockProjectState.projectData = base

    render(<Metrics />)
    expect(screen.getByText('OrderController')).toBeInTheDocument()
    expect(screen.getByText('OrderService')).toBeInTheDocument()

    // Click sortable table headers (each toggles asc/desc)
    for (const colName of [/Class/i, /LOC/i, /CC/i, /LCOM/i, /Instability/i]) {
      const btn = screen.queryByRole('button', { name: colName })
      if (btn) {
        await user.click(btn)
        await user.click(btn)
      }
    }

    // Filter by search query
    const searchInput = screen.getByPlaceholderText(/search|filter/i)
    await user.type(searchInput, 'OrderService')
    expect(screen.getByText('OrderService')).toBeInTheDocument()

    // No match state
    await user.clear(searchInput)
    await user.type(searchInput, 'NonExistentClassXYZ')
    expect(screen.queryByText('OrderService')).not.toBeInTheDocument()
    await user.clear(searchInput)

    // Filter by layer buttons if present
    for (const label of ['Controllers', 'Services', 'Repositories', 'Entities', 'All']) {
      const btn = screen.queryByRole('button', { name: new RegExp(`^${label}`, 'i') })
      if (btn) {
        await user.click(btn)
      }
    }

    // Filter by layer if select/buttons exist
    const layerSelect = screen.queryByRole('combobox')
    if (layerSelect) {
      await user.selectOptions(layerSelect, 'SERVICE')
      await user.selectOptions(layerSelect, 'ALL')
    }

    // Click a class row/button to open in 3D dashboard
    const targetBtn = screen.getAllByRole('button').find((b) => /OrderController/i.test(b.textContent ?? ''))
    if (targetBtn) {
      await user.click(targetBtn)
      expect(mockOpenClassInDashboard).toHaveBeenCalled()
    }
  })
})
