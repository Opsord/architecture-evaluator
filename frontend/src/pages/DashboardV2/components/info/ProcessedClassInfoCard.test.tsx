import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { makeUnit } from '../../../../test/fixtures'
import { JavaFileType } from '../../../../types/class/JavaFileType'
import ProcessedClassInfoCard from './ProcessedClassInfoCard'

describe('ProcessedClassInfoCard', () => {
  it('renders rich class metrics, toggles collapsible sections and invokes onClose', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const unit = makeUnit({
      name: 'PaymentService',
      packageName: 'com.acme.billing.application',
      linesOfCode: 240,
      cyclomaticComplexity: 45,
      cohesion: 0.85,
      instability: 0.75,
      afferentCoupling: 2,
      efferentCoupling: 6,
      hexagonalRole: 'APPLICATION',
      classDependencies: ['com.acme.billing.port.PaymentGateway'],
      dependentClasses: ['com.acme.billing.web.PaymentController'],
    })

    render(<ProcessedClassInfoCard unit={unit} onClose={onClose} />)
    expect(screen.getByText('PaymentService')).toBeInTheDocument()

    // Click any expandable section buttons (e.g. Complexity, Coupling, Cohesion, Dependencies)
    const buttons = screen.getAllByRole('button')
    for (const btn of buttons) {
      if (btn.getAttribute('aria-expanded') !== null) {
        await user.click(btn)
        await user.click(btn)
      }
    }

    const closeBtn = screen.getByRole('button', { name: /Close/i })
    await user.click(closeBtn)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('renders interface / N/A cohesion and pure domain badge variants', () => {
    const unit = makeUnit({
      name: 'OrderPort',
      packageName: 'com.acme.orders.domain',
      javaFileType: JavaFileType.INTERFACE,
      cyclomaticComplexity: 12,
      hexagonalRole: 'OUTBOUND_PORT',
    })
    render(<ProcessedClassInfoCard unit={unit} onClose={vi.fn()} />)
    expect(screen.getByText('OrderPort')).toBeInTheDocument()
  })
})
