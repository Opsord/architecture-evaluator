import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectAnalysisDTO } from '../types/ProjectAnalysisInstance'

const {
  mockListSavedProjects,
  mockGetSavedProject,
  mockSaveProjectRecord,
  mockDeleteSavedProject,
  mockReadActiveProjectId,
  mockWriteActiveProjectId,
} = vi.hoisted(() => ({
  mockListSavedProjects: vi.fn(),
  mockGetSavedProject: vi.fn(),
  mockSaveProjectRecord: vi.fn(),
  mockDeleteSavedProject: vi.fn(),
  mockReadActiveProjectId: vi.fn(),
  mockWriteActiveProjectId: vi.fn(),
}))

vi.mock('../services/projectStorage.ts', () => ({
  countProjectClasses: (d: ProjectAnalysisDTO) => (d.controllers?.length ?? 0) + (d.services?.length ?? 0),
  extractSubProjectsMeta: () => undefined,
  readLastSubProjectIndex: () => 0,
  writeLastSubProjectIndex: vi.fn(),
  listSavedProjects: mockListSavedProjects,
  getSavedProject: mockGetSavedProject,
  saveProjectRecord: mockSaveProjectRecord,
  deleteSavedProject: mockDeleteSavedProject,
  readActiveProjectId: mockReadActiveProjectId,
  writeActiveProjectId: mockWriteActiveProjectId,
}))

import { ProjectProvider, useProjectContext } from './ProjectContext'

const makeProject = (name: string): ProjectAnalysisDTO =>
  ({
    projectName: name,
    controllers: [{}],
    services: [],
    repositories: [],
    entities: [],
    documents: [],
    otherClasses: [],
    testClasses: [],
  }) as unknown as ProjectAnalysisDTO

describe('ProjectContext', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockListSavedProjects.mockResolvedValue([])
    mockGetSavedProject.mockResolvedValue(null)
    mockSaveProjectRecord.mockResolvedValue(undefined)
    mockDeleteSavedProject.mockResolvedValue(undefined)
    mockReadActiveProjectId.mockReturnValue(null)
  })

  it('throws when used outside ProjectProvider', () => {
    expect(() => renderHook(() => useProjectContext())).toThrow(
      'useProjectContext must be used within a ProjectProvider',
    )
  })

  it('hydrates from existing saved project when available', async () => {
    const storedData = makeProject('Stored App')
    mockListSavedProjects.mockResolvedValueOnce([
      { id: 'p-1', name: 'Stored App', classCount: 1, savedAt: 100 },
      { id: 'p-2', name: 'Second App', classCount: 1, savedAt: 50 },
    ])
    mockReadActiveProjectId.mockReturnValueOnce('p-1')
    mockGetSavedProject.mockResolvedValueOnce({
      id: 'p-1',
      name: 'Stored App',
      classCount: 1,
      savedAt: 100,
      data: storedData,
    })

    const { result } = renderHook(() => useProjectContext(), {
      wrapper: ProjectProvider,
    })

    await waitFor(() => expect(result.current.isLoadingInitialData).toBe(false))
    expect(result.current.activeProjectId).toBe('p-1')
    expect(result.current.projectData?.projectName).toBe('Stored App')
    expect(result.current.savedProjects).toHaveLength(2)

    // Selecting already active project is a no-op
    await act(async () => {
      await result.current.selectSavedProject('p-1')
    })

    // Selecting another project loads from storage
    const secondData = makeProject('Second App')
    mockGetSavedProject.mockResolvedValueOnce({
      id: 'p-2',
      name: 'Second App',
      classCount: 1,
      savedAt: 50,
      data: secondData,
    })
    await act(async () => {
      await result.current.selectSavedProject('p-2')
    })
    expect(result.current.activeProjectId).toBe('p-2')
    expect(result.current.projectData?.projectName).toBe('Second App')

    // Removing active project deletes it and clears or falls back
    await act(async () => {
      await result.current.removeSavedProject('p-2')
    })
    expect(mockDeleteSavedProject).toHaveBeenCalledWith('p-2')
    expect(result.current.savedProjects).toHaveLength(1)

    // Removing remaining project clears active state
    await act(async () => {
      await result.current.removeSavedProject('p-1')
    })
    expect(result.current.activeProjectId).toBeNull()
    expect(result.current.projectData).toBeNull()
  })

  it('loads sample project in dev mode when no saved projects exist and supports setProjectData and retry', async () => {
    const { result } = renderHook(() => useProjectContext(), {
      wrapper: ProjectProvider,
    })

    await waitFor(() => expect(result.current.isLoadingInitialData).toBe(false))
    expect(result.current.activeProjectId).toBe('sample-demo-project')
    expect(result.current.projectData).not.toBeNull()
    expect(mockSaveProjectRecord).toHaveBeenCalled()

    const custom = makeProject('  My New App  ')
    act(() => {
      result.current.setProjectData(custom)
    })
    expect(result.current.projectData?.projectName).toBe('  My New App  ')
    expect(result.current.savedProjects[0]?.name).toBe('My New App')

    act(() => {
      result.current.retryLoadInitialData()
    })
    await waitFor(() => expect(result.current.isLoadingInitialData).toBe(false))
  })
})
