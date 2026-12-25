import axios from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockGet, mockPost, mockDelete, mockDefaults, mockIsDesktopRuntime } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
  mockDelete: vi.fn(),
  mockDefaults: {
    baseURL: '/api/orchestrator',
    headers: { common: {} as Record<string, string> },
  },
  mockIsDesktopRuntime: vi.fn(() => false),
}))

vi.mock('axios', async (importOriginal) => {
  const actual = await importOriginal<typeof import('axios')>()
  return {
    ...actual,
    default: {
      ...actual.default,
      create: vi.fn(() => ({
        get: mockGet,
        post: mockPost,
        delete: mockDelete,
        defaults: mockDefaults,
      })),
    },
  }
})

vi.mock('./desktopRuntime.ts', () => ({
  isDesktopRuntime: mockIsDesktopRuntime,
}))

import {
  analyzeGitHubRepo,
  analyzeProjectUpload,
  cancelAnalysisJob,
  configureDesktopApi,
  extractApiErrorMessage,
  getAnalysisJobStatus,
  isRequestCanceled,
} from './api'

describe('api service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockDefaults.baseURL = '/api/orchestrator'
    mockDefaults.headers.common = {}
    mockIsDesktopRuntime.mockReturnValue(false)
  })

  it('configures desktop API baseURL and token header', () => {
    configureDesktopApi('http://127.0.0.1:4321', 'secret-token')
    expect(mockDefaults.baseURL).toBe('http://127.0.0.1:4321')
    expect(mockDefaults.headers.common['X-Archev-Token']).toBe('secret-token')
  })

  it('posts FormData with project file in analyzeProjectUpload', async () => {
    const file = new File(['zip-bytes'], 'demo.zip', { type: 'application/zip' })
    const controller = new AbortController()
    mockPost.mockResolvedValueOnce({ data: { projectName: 'demo' } })

    const result = await analyzeProjectUpload(file, controller.signal)
    expect(result).toEqual({ data: { projectName: 'demo' } })
    expect(mockPost).toHaveBeenCalledTimes(1)
    const [url, body, config] = mockPost.mock.calls[0] as [string, FormData, { signal?: AbortSignal }]
    expect(url).toBe('/analyze-upload')
    expect(body).toBeInstanceOf(FormData)
    expect(body.get('project')).toBe(file)
    expect(config.signal).toBe(controller.signal)
  })

  it('posts repoUrl query param in analyzeGitHubRepo', async () => {
    const controller = new AbortController()
    mockPost.mockResolvedValueOnce({ data: { projectName: 'repo' } })

    const result = await analyzeGitHubRepo('https://github.com/org/repo', controller.signal)
    expect(result).toEqual({ data: { projectName: 'repo' } })
    expect(mockPost).toHaveBeenCalledWith('/analyze-github', null, {
      params: { repoUrl: 'https://github.com/org/repo' },
      signal: controller.signal,
    })
  })

  it('detects canceled requests from axios Cancel or ERR_CANCELED', () => {
    expect(isRequestCanceled(new axios.CanceledError('aborted'))).toBe(true)
    expect(isRequestCanceled({ code: 'ERR_CANCELED' })).toBe(true)
    expect(isRequestCanceled({ code: 'OTHER' })).toBe(false)
    expect(isRequestCanceled(null)).toBe(false)
    expect(isRequestCanceled('err')).toBe(false)
  })

  it('extracts timeout, problem details, HTTP status, network and fallback errors', () => {
    const makeAxiosErr = (overrides: Record<string, unknown>) => ({
      isAxiosError: true,
      ...overrides,
    })

    expect(extractApiErrorMessage(makeAxiosErr({ code: 'ECONNABORTED' }))).toContain('timed out')
    expect(
      extractApiErrorMessage(makeAxiosErr({ response: { data: { detail: 'Custom detail' }, status: 400 } })),
    ).toBe('Custom detail')
    expect(
      extractApiErrorMessage(makeAxiosErr({ response: { data: { detail: '   ', title: 'Custom title' }, status: 400 } })),
    ).toBe('Custom title')
    expect(
      extractApiErrorMessage(makeAxiosErr({ response: { data: { message: 'Custom message' }, status: 400 } })),
    ).toBe('Custom message')
    expect(extractApiErrorMessage(makeAxiosErr({ response: { status: 413 } }))).toContain('150 MB')
    expect(extractApiErrorMessage(makeAxiosErr({ response: { status: 404 } }))).toContain('could not be found')
    expect(extractApiErrorMessage(makeAxiosErr({ response: { status: 502 } }))).toContain('temporarily unavailable')
    expect(extractApiErrorMessage(makeAxiosErr({ response: { status: 503 } }))).toContain('temporarily unavailable')
    expect(extractApiErrorMessage(makeAxiosErr({ response: { status: 504 } }))).toContain('temporarily unavailable')

    expect(extractApiErrorMessage(makeAxiosErr({ response: undefined }))).toContain('Unable to reach')
    mockIsDesktopRuntime.mockReturnValue(true)
    expect(extractApiErrorMessage(makeAxiosErr({ response: undefined }))).toContain('local analysis engine')

    expect(extractApiErrorMessage(makeAxiosErr({ response: { status: 500, data: 'plain' } }))).toContain(
      'unexpected error',
    )
    expect(extractApiErrorMessage(new Error('boom'))).toContain('unexpected error')
  })

  it('validates jobId before calling job status or cancel endpoints', async () => {
    mockGet.mockResolvedValueOnce({ data: { jobId: 'job_123-abc', status: 'RUNNING' } })
    mockDelete.mockResolvedValueOnce(undefined)

    await getAnalysisJobStatus('job_123-abc')
    expect(mockGet).toHaveBeenCalledWith('/jobs/job_123-abc', { signal: undefined })

    await cancelAnalysisJob('job_123-abc')
    expect(mockDelete).toHaveBeenCalledWith('/jobs/job_123-abc')

    expect(() => getAnalysisJobStatus('../admin')).toThrow('Invalid analysis job ID.')
    await expect(cancelAnalysisJob('job/../../secret')).rejects.toThrow('Invalid analysis job ID.')
  })
})
