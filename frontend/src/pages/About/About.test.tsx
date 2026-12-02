import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { NavigationProvider, useNavigation } from '../../context/NavigationContext'
import { THESIS_INFO } from '../../config/demo'
import About from './index'

function PageProbe() {
  const { currentPage } = useNavigation()
  return <div data-testid="current-page">{currentPage}</div>
}

describe('About page', () => {
  it('renders all six sections, empirical metrics, comparison table, and thesis link', () => {
    render(
      <NavigationProvider>
        <About />
      </NavigationProvider>,
    )

    expect(screen.getByRole('heading', { name: /ArchEv — Architecture Evaluator/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /The 3D Visual Metaphor/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Key Capabilities & Use Cases/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /System Architecture & Tech Stack/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Quality Metrics & Tool Comparison/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Thesis Roadmap/i })).toBeInTheDocument()

    expect(screen.getByText(/90\.31/)).toBeInTheDocument()
    expect(screen.getByText(/0\.1%/)).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'SonarQube' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'CodeCity' })).toBeInTheDocument()

    const thesisLinks = screen.getAllByRole('link', { name: /Thesis|Digital Library Record/i })
    expect(thesisLinks.length).toBeGreaterThan(0)
    expect(thesisLinks[0]).toHaveAttribute('href', THESIS_INFO.url)
  })

  it('navigates to Dashboard and Guide from action buttons', async () => {
    const user = userEvent.setup()

    render(
      <NavigationProvider>
        <About />
        <PageProbe />
      </NavigationProvider>,
    )

    await user.click(screen.getByRole('button', { name: /Open 3D/i }))
    expect(screen.getByTestId('current-page')).toHaveTextContent('dashboard')

    await user.click(screen.getByRole('button', { name: /Full visual legend in Guide/i }))
    expect(screen.getByTestId('current-page')).toHaveTextContent('instructions')
  })
})
