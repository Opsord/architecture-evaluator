import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DesktopUpdateHandle } from '../services/desktopUpdater'

const { mockIsDesktopRuntime, mockCheckForDesktopUpdate, mockRelaunchDesktopApp } = vi.hoisted(() => ({
  mockIsDesktopRuntime: vi.fn(() => false),
  mockCheckForDesktopUpdate: vi.fn(),
  mockRelaunchDesktopApp: vi.fn(),
}))

vi.mock('../services/desktopRuntime', () => ({
  isDesktopRuntime: mockIsDesktopRuntime,
}))

vi.mock('../services/desktopUpdater', () => ({
  checkForDesktopUpdate: mockCheckForDesktopUpdate,
  relaunchDesktopApp: mockRelaunchDesktopApp,
}))

import DesktopUpdateControl from './DesktopUpdateControl'

describe('DesktopUpdateControl', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIsDesktopRuntime.mockReturnValue(true)
    mockCheckForDesktopUpdate.mockResolvedValue(null)
    mockRelaunchDesktopApp.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders nothing when not in desktop runtime', () => {
    mockIsDesktopRuntime.mockReturnValue(false)
    const { container } = render(<DesktopUpdateControl />)
    expect(container.firstChild).toBeNull()
    expect(mockCheckForDesktopUpdate).not.toHaveBeenCalled()
  })

  it('handles manual check -> up-to-date -> timer reset to idle and check error', async () => {
    vi.useFakeTimers()
    mockCheckForDesktopUpdate
      .mockResolvedValueOnce(null) // initial silent check
      .mockResolvedValueOnce(null) // manual check -> up-to-date
      .mockRejectedValueOnce(new Error('Network offline')) // manual check -> error

    render(<DesktopUpdateControl />)
    await act(async () => {
      await Promise.resolve()
    })

    const btn = screen.getByRole('button', { name: /Check for updates/i })
    fireEvent.click(btn)
    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.getByText('Up to date')).toBeInTheDocument()

    await act(async () => {
      vi.advanceTimersByTime(4100)
    })
    expect(screen.getByText('Check for updates')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Check for updates/i }))
    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.getByText('Network offline')).toBeInTheDocument()
  })

  it('ignores errors during initial silent check', async () => {
    mockCheckForDesktopUpdate.mockRejectedValueOnce('silent-fail')
    render(<DesktopUpdateControl />)
    await waitFor(() => expect(mockCheckForDesktopUpdate).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Check for updates')).toBeInTheDocument()
  })

  it('shows available update, downloads with progress, restarts and handles install failure', async () => {
    let resolveDownload!: () => void
    let onProgressCb: ((p: { percent: number | null }) => void) | undefined
    const handle: DesktopUpdateHandle = {
      version: '1.2.3',
      currentVersion: '0.1.0',
      downloadAndInstall: vi.fn((cb) => {
        onProgressCb = cb
        return new Promise<void>((res) => {
          resolveDownload = res
        })
      }),
    }
    mockCheckForDesktopUpdate.mockResolvedValueOnce(handle)

    render(<DesktopUpdateControl />)
    await waitFor(() => expect(screen.getByText('v1.2.3')).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: /Install & Restart/i }))
    expect(screen.getByText('Downloading update...')).toBeInTheDocument()

    act(() => {
      onProgressCb?.({ percent: 65 })
    })
    expect(screen.getByText('65%')).toBeInTheDocument()

    await act(async () => {
      resolveDownload()
      await Promise.resolve()
    })
    expect(mockRelaunchDesktopApp).toHaveBeenCalledTimes(1)
  })

  it('handles install error and collapsed mode states', async () => {
    const failingHandle: DesktopUpdateHandle = {
      version: '2.0.0',
      currentVersion: '0.1.0',
      downloadAndInstall: vi.fn().mockRejectedValueOnce(new Error('Disk full')),
    }
    mockCheckForDesktopUpdate.mockResolvedValueOnce(failingHandle)

    render(<DesktopUpdateControl collapsed={true} />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Update available: v2.0.0' })).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: 'Update available: v2.0.0' }))
    await waitFor(() => expect(failingHandle.downloadAndInstall).toHaveBeenCalledTimes(1))

    // Collapsed mode when no update -> manual check -> up-to-date
    mockCheckForDesktopUpdate.mockResolvedValueOnce(null)
    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'App is up to date' })).toBeInTheDocument())
  })
})
