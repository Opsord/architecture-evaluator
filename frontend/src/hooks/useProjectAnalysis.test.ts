import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectAnalysisDTO } from '../types/ProjectAnalysisInstance'

const { mockSetCurrentPage, mockSetProjectData, mockExtractApiErrorMessage, mockIsRequestCanceled } = vi.hoisted(
  () => ({
    mockSetCurrentPage: vi.fn(),
    mockSetProjectData: vi.fn(),
    mockExtractApiErrorMessage: vi.fn(() => 'Mapped API error'),
    mockIsRequestCanceled: vi.fn(() => false),
  }),
)

vi.mock('../context/NavigationContext', () => ({
  useNavigation: () => ({ setCurrentPage: mockSetCurrentPage }),
}))

vi.mock('../context/ProjectContext', () => ({
  useProjectContext: () => ({ setProjectData: mockSetProjectData }),
}))

vi.mock('../services/api', () => ({
  extractApiErrorMessage: mockExtractApiErrorMessage,
  isRequestCanceled: mockIsRequestCanceled,
}))

import { useProjectAnalysis } from './useProjectAnalysis'

describe('useProjectAnalysis', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIsRequestCanceled.mockReturnValue(false)
  })

  it('runs analysis successfully, updates project data and navigates to dashboard', async () => {
    const onLoadingChange = vi.fn()
    const { result } = renderHook(() => useProjectAnalysis({ onLoadingChange }))
    const dto = { projectName: 'Demo' } as ProjectAnalysisDTO

    await act(async () => {
      await result.current.runAnalysis(async () => ({ data: dto }))
    })

    expect(mockSetProjectData).toHaveBeenCalledWith(dto)
    expect(mockSetCurrentPage).toHaveBeenCalledWith('dashboard')
    expect(result.current.isLoading).toBe(false)
    expect(result.current.errorMessage).toBeNull()
    expect(onLoadingChange).toHaveBeenCalledWith(true)
    expect(onLoadingChange).toHaveBeenCalledWith(false)
  })

  it('sets mapped error message on failure and clears it via clearError', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useProjectAnalysis())

    await act(async () => {
      await result.current.runAnalysis(async () => {
        throw new Error('network down')
      })
    })

    expect(result.current.errorMessage).toBe('Mapped API error')
    expect(errorSpy).toHaveBeenCalled()

    act(() => {
      result.current.clearError()
    })
    expect(result.current.errorMessage).toBeNull()
    errorSpy.mockRestore()
  })

  it('ignores canceled requests without setting error', async () => {
    mockIsRequestCanceled.mockReturnValue(true)
    const { result } = renderHook(() => useProjectAnalysis())

    await act(async () => {
      await result.current.runAnalysis(async () => {
        throw { code: 'ERR_CANCELED' }
      })
    })

    expect(result.current.errorMessage).toBeNull()
    expect(mockSetProjectData).not.toHaveBeenCalled()
  })

  it('aborts in-flight request on unmount', () => {
    const onLoadingChange = vi.fn()
    const { result, unmount } = renderHook(() => useProjectAnalysis({ onLoadingChange }))
    let capturedSignal: AbortSignal | undefined

    act(() => {
      void result.current.runAnalysis(
        (signal) =>
          new Promise(() => {
            capturedSignal = signal
          }),
      )
    })

    unmount()
    expect(capturedSignal?.aborted).toBe(true)
    expect(onLoadingChange).toHaveBeenLastCalledWith(false)
  })
})
