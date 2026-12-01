import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectAnalysisDTO } from '../types/ProjectAnalysisInstance'
import {
  ACTIVE_PROJECT_STORAGE_KEY,
  countProjectClasses,
  deleteSavedProject,
  getSavedProject,
  listSavedProjects,
  readActiveProjectId,
  saveProjectRecord,
  writeActiveProjectId,
  type SavedProjectRecord,
} from './projectStorage'

function createFakeIndexedDB(initial: SavedProjectRecord[] = [], shouldFailOpen = false) {
  const storeMap = new Map<string, SavedProjectRecord>(initial.map((r) => [r.id, r]))
  const storeNames = {
    contains: vi.fn(() => false),
  }

  const makeDb = () => ({
    objectStoreNames: storeNames,
    createObjectStore: vi.fn(),
    close: vi.fn(),
    transaction: vi.fn(() => {
      const tx: {
        objectStore: () => unknown
        oncomplete: (() => void) | null
        onerror: (() => void) | null
        error: Error | null
      } = {
        oncomplete: null,
        onerror: null,
        error: null,
        objectStore: () => ({
          getAll: () => {
            const req: { result?: SavedProjectRecord[]; onsuccess: (() => void) | null; onerror: (() => void) | null } = {
              onsuccess: null,
              onerror: null,
            }
            queueMicrotask(() => {
              req.result = Array.from(storeMap.values())
              req.onsuccess?.()
              tx.oncomplete?.()
            })
            return req
          },
          get: (id: string) => {
            const req: { result?: SavedProjectRecord; onsuccess: (() => void) | null; onerror: (() => void) | null } = {
              onsuccess: null,
              onerror: null,
            }
            queueMicrotask(() => {
              req.result = storeMap.get(id)
              req.onsuccess?.()
              tx.oncomplete?.()
            })
            return req
          },
          put: (record: SavedProjectRecord) => {
            storeMap.set(record.id, record)
            queueMicrotask(() => {
              tx.oncomplete?.()
            })
          },
          delete: (id: string) => {
            storeMap.delete(id)
            queueMicrotask(() => {
              tx.oncomplete?.()
            })
          },
        }),
      }
      return tx
    }),
  })

  return {
    open: vi.fn(() => {
      const req: {
        result?: ReturnType<typeof makeDb>
        error?: Error
        onupgradeneeded: (() => void) | null
        onsuccess: (() => void) | null
        onerror: (() => void) | null
      } = {
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      }
      queueMicrotask(() => {
        if (shouldFailOpen) {
          req.error = new Error('Open failed')
          req.onerror?.()
          return
        }
        req.result = makeDb()
        req.onupgradeneeded?.()
        req.onsuccess?.()
      })
      return req
    }),
  }
}

describe('projectStorage service', () => {
  const originalIndexedDB = window.indexedDB

  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    Object.defineProperty(window, 'indexedDB', {
      value: originalIndexedDB,
      configurable: true,
      writable: true,
    })
    vi.restoreAllMocks()
  })

  it('counts classes across all project buckets', () => {
    const dto = {
      controllers: [{}],
      services: [{}, {}],
      repositories: [{}],
      entities: [],
      documents: [{}],
      otherClasses: [{}],
      testClasses: [{}, {}],
    } as unknown as ProjectAnalysisDTO

    expect(countProjectClasses(dto)).toBe(8)
    expect(countProjectClasses({} as ProjectAnalysisDTO)).toBe(0)
  })

  it('reads and writes active project id in localStorage', () => {
    expect(readActiveProjectId()).toBeNull()
    writeActiveProjectId('proj-1')
    expect(window.localStorage.getItem(ACTIVE_PROJECT_STORAGE_KEY)).toBe('proj-1')
    expect(readActiveProjectId()).toBe('proj-1')
    writeActiveProjectId(null)
    expect(readActiveProjectId()).toBeNull()
  })

  it('handles localStorage errors gracefully', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(readActiveProjectId()).toBeNull()
    expect(() => writeActiveProjectId('p1')).not.toThrow()
  })

  it('lists, saves, gets and deletes projects via IndexedDB', async () => {
    const fakeIdb = createFakeIndexedDB([
      { id: 'old', name: 'Old', classCount: 1, savedAt: 100, data: {} as ProjectAnalysisDTO },
      { id: 'new', name: 'New', classCount: 2, savedAt: 200, isSample: true, data: {} as ProjectAnalysisDTO },
    ])
    Object.defineProperty(window, 'indexedDB', { value: fakeIdb, configurable: true, writable: true })

    const list = await listSavedProjects()
    expect(list.map((p) => p.id)).toEqual(['new', 'old'])

    await saveProjectRecord({
      id: 'added',
      name: 'Added',
      classCount: 3,
      savedAt: 300,
      data: {} as ProjectAnalysisDTO,
    })

    const fetched = await getSavedProject('added')
    expect(fetched?.name).toBe('Added')
    expect(await getSavedProject('missing')).toBeNull()

    await deleteSavedProject('added')
    expect(await getSavedProject('added')).toBeNull()
  })

  it('falls back safely when IndexedDB is unavailable or fails', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true, writable: true })

    expect(await listSavedProjects()).toEqual([])
    expect(await getSavedProject('x')).toBeNull()
    await saveProjectRecord({ id: 'x', name: 'X', classCount: 0, savedAt: 1, data: {} as ProjectAnalysisDTO })
    await deleteSavedProject('x')
    expect(warnSpy).toHaveBeenCalledTimes(2)

    Object.defineProperty(window, 'indexedDB', {
      value: createFakeIndexedDB([], true),
      configurable: true,
      writable: true,
    })
    expect(await listSavedProjects()).toEqual([])
  })
})
