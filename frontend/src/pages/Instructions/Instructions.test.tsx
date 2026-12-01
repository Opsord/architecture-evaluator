import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const { mockSetCurrentPage } = vi.hoisted(() => ({
  mockSetCurrentPage: vi.fn(),
}))

vi.mock('../../context/NavigationContext', () => ({
  useNavigation: () => ({ setCurrentPage: mockSetCurrentPage }),
}))

import Instructions from './index'

describe('Instructions page', () => {
  it('switches across all 4 guide tabs and navigates via CTA button', async () => {
    const user = userEvent.setup()
    render(<Instructions />)

    expect(screen.getByText('4 Interactive 3D Views')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /Architecture/i }))
    expect(screen.getByText('Architectural Classification')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /Metrics/i }))
    expect(screen.getByText('AST Maintainability Metrics')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /Visual Legend/i }))
    expect(screen.getByText('3D Visual Encoding')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Open Projects|Open Sample 3D/i }))
    expect(mockSetCurrentPage).toHaveBeenCalled()
  })
})
