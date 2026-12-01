import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ErrorBoundary from './ErrorBoundary'

function Boom(): never {
  throw new Error('WebGL context lost')
}

describe('ErrorBoundary', () => {
  it('renders children normally when no error occurs', () => {
    render(
      <ErrorBoundary onGoHome={vi.fn()}>
        <div>Healthy Child</div>
      </ErrorBoundary>,
    )
    expect(screen.getByText('Healthy Child')).toBeInTheDocument()
  })

  it('catches errors, displays fallback alert and invokes onGoHome', async () => {
    const user = userEvent.setup()
    const onGoHome = vi.fn()
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary onGoHome={onGoHome}>
        <Boom />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByText('WebGL context lost')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Back to Home' }))
    expect(onGoHome).toHaveBeenCalledTimes(1)
    errorSpy.mockRestore()
  })
})
