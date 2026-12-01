import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { mockInvoke, mockIsTauri, mockListen } = vi.hoisted(() => ({
  mockInvoke: vi.fn(),
  mockIsTauri: vi.fn(() => false),
  mockListen: vi.fn(),
}))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: mockInvoke,
  isTauri: mockIsTauri,
}))

vi.mock('@tauri-apps/api/event', () => ({
  listen: mockListen,
}))

import {
  getDesktopBackendStatus,
  isDesktopRuntime,
  restartDesktopBackend,
  waitForDesktopBackend,
  type DesktopBackendStatus,
} from './desktopRuntime'

describe('desktopRuntime service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('delegates isDesktopRuntime, getDesktopBackendStatus and restartDesktopBackend', async () => {
    mockIsTauri.mockReturnValue(true)
    expect(isDesktopRuntime()).toBe(true)

    const status: DesktopBackendStatus = { url: 'http://localhost:9999', token: 'tok', ready: true, error: null }
    mockInvoke.mockResolvedValueOnce(status).mockResolvedValueOnce(status)

    expect(await getDesktopBackendStatus()).toEqual(status)
    expect(mockInvoke).toHaveBeenCalledWith('get_backend_status')

    expect(await restartDesktopBackend()).toEqual(status)
    expect(mockInvoke).toHaveBeenCalledWith('restart_backend')
  })

  it('resolves immediately when initial status is ready', async () => {
    mockInvoke.mockResolvedValueOnce({ url: 'http://127.0.0.1:8080', token: 'abc', ready: true, error: null })
    await expect(waitForDesktopBackend()).resolves.toEqual({ url: 'http://127.0.0.1:8080', token: 'abc' })
    expect(mockListen).not.toHaveBeenCalled()
  })

  it('rejects immediately when initial status has error', async () => {
    mockInvoke.mockResolvedValueOnce({ url: null, token: null, ready: false, error: 'Port busy' })
    await expect(waitForDesktopBackend()).rejects.toThrow('Port busy')
  })

  it('rejects when signal is already aborted', async () => {
    mockInvoke.mockResolvedValueOnce({ url: null, token: null, ready: false, error: null })
    const controller = new AbortController()
    controller.abort()
    await expect(waitForDesktopBackend(controller.signal)).rejects.toThrow('Startup cancelled.')
  })

  it('resolves via backend-ready event and cleans up listeners', async () => {
    mockInvoke.mockResolvedValueOnce({ url: null, token: null, ready: false, error: null })
    const unlistenReady = vi.fn()
    const unlistenError = vi.fn()
    const handlers: Record<string, (e: { payload: DesktopBackendStatus }) => void> = {}

    mockListen.mockImplementation(async (eventName: string, cb: (e: { payload: DesktopBackendStatus }) => void) => {
      handlers[eventName] = cb
      return eventName === 'backend-ready' ? unlistenReady : unlistenError
    })

    const promise = waitForDesktopBackend()
    await vi.advanceTimersByTimeAsync(0)

    handlers['backend-ready']?.({
      payload: { url: 'http://localhost:5000', token: 't1', ready: true, error: null },
    })

    await expect(promise).resolves.toEqual({ url: 'http://localhost:5000', token: 't1' })
    expect(unlistenReady).toHaveBeenCalled()
    expect(unlistenError).toHaveBeenCalled()
  })

  it('rejects via backend-error event', async () => {
    mockInvoke.mockResolvedValueOnce({ url: null, token: null, ready: false, error: null })
    const handlers: Record<string, (e: { payload: DesktopBackendStatus }) => void> = {}
    mockListen.mockImplementation(async (eventName: string, cb: (e: { payload: DesktopBackendStatus }) => void) => {
      handlers[eventName] = cb
      return vi.fn()
    })

    const promise = waitForDesktopBackend()
    await vi.advanceTimersByTimeAsync(0)

    handlers['backend-error']?.({
      payload: { url: null, token: null, ready: false, error: null },
    })

    await expect(promise).rejects.toThrow('Failed to start the local analysis engine.')
  })

  it('resolves via polling when backend becomes ready', async () => {
    mockInvoke
      .mockResolvedValueOnce({ url: null, token: null, ready: false, error: null })
      .mockResolvedValueOnce({ url: 'http://localhost:7777', token: 'poll-tok', ready: true, error: null })
    mockListen.mockResolvedValue(vi.fn())

    const promise = waitForDesktopBackend()
    await vi.advanceTimersByTimeAsync(450)
    await expect(promise).resolves.toEqual({ url: 'http://localhost:7777', token: 'poll-tok' })
  })

  it('rejects via polling when backend reports error or throws', async () => {
    mockInvoke
      .mockResolvedValueOnce({ url: null, token: null, ready: false, error: null })
      .mockResolvedValueOnce({ url: null, token: null, ready: false, error: 'Crash' })
    mockListen.mockResolvedValue(vi.fn())

    const p1 = waitForDesktopBackend()
    const expectation1 = expect(p1).rejects.toThrow('Crash')
    await vi.advanceTimersByTimeAsync(450)
    await expectation1

    mockInvoke
      .mockResolvedValueOnce({ url: null, token: null, ready: false, error: null })
      .mockRejectedValueOnce('string-failure')
    const p2 = waitForDesktopBackend()
    const expectation2 = expect(p2).rejects.toThrow('string-failure')
    await vi.advanceTimersByTimeAsync(450)
    await expectation2
  })
})
