import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import DashboardLegend from './DashboardLegend'

describe('DashboardLegend', () => {
  it('renders legend sections, toggles tabs/collapsible items and calls onClose', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<DashboardLegend onClose={onClose} />)

    const buttons = screen.getAllByRole('button')
    for (const btn of buttons) {
      if (!/Close/i.test(btn.getAttribute('aria-label') ?? '') && !/Close/i.test(btn.textContent ?? '')) {
        await user.click(btn)
      }
    }

    const closeBtn = screen.getByRole('button', { name: /Close/i })
    await user.click(closeBtn)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
