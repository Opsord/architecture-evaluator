import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockIsDesktopRuntime, mockWaitForDesktopBackend, mockRestartDesktopBackend, mockConfigureDesktopApi } =
  vi.hoisted(() => ({
    mockIsDesktopRuntime: vi.fn(() => false),
    mockWaitForDesktopBackend: vi.fn(),
    mockRestartDesktopBackend: vi.fn(),
    mockConfigureDesktopApi: vi.fn(),
  }))

vi.mock('./services/desktopRuntime', () => ({
  isDesktopRuntime: mockIsDesktopRuntime,
  waitForDesktopBackend: mockWaitForDesktopBackend,
  restartDesktopBackend: mockRestartDesktopBackend,
}))

vi.mock('./services/api', () => ({
  configureDesktopApi: mockConfigureDesktopApi,
}))

vi.mock('./components/Layout', () => ({
  default: () => <div data-testid="layout-shell">Layout Shell</div>,
}))

import App from './App'

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIsDesktopRuntime.mockReturnValue(false)
  })

  it('renders Layout directly when not running in desktop mode', () => {
    render(<App />)
    expect(screen.getByTestId('layout-shell')).toBeInTheDocument()
  })

  it('waits for desktop backend, configures API and renders Layout', async () => {
    mockIsDesktopRuntime.mockReturnValue(true)
    mockWaitForDesktopBackend.mockResolvedValueOnce({ url: 'http://127.0.0.1:9000', token: 'tok' })

    render(<App />)
    expect(screen.getByText(/Starting Architecture Evaluator engine/i)).toBeInTheDocument()

    await waitFor(() => expect(screen.getByTestId('layout-shell')).toBeInTheDocument())
    expect(mockConfigureDesktopApi).toHaveBeenCalledWith('http://127.0.0.1:9000', 'tok')
  })

  it('shows startup error and retries desktop backend on click', async () => {
    const user = userEvent.setup()
    mockIsDesktopRuntime.mockReturnValue(true)
    mockWaitForDesktopBackend
      .mockRejectedValueOnce(new Error('Java not found'))
      .mockResolvedValueOnce({ url: 'http://127.0.0.1:9001', token: 'tok2' })
    mockRestartDesktopBackend.mockResolvedValueOnce({ url: null, token: null, ready: false, error: null })

    render(<App />)
    await waitFor(() => expect(screen.getByText('Java not found')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.getByTestId('layout-shell')).toBeInTheDocument())
    expect(mockRestartDesktopBackend).toHaveBeenCalledTimes(1)
  })
})
