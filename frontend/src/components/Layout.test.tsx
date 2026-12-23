import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { NavigationProvider } from '../context/NavigationContext'

vi.mock('../context/ProjectContext', () => ({
  useProjectContext: () => ({ setProjectData: vi.fn() }),
}))

vi.mock('../pages/Home', () => ({ default: () => <div>Home Page</div> }))
vi.mock('../pages/ProjectLoad', () => ({ default: () => <div>ProjectLoad Page</div> }))
vi.mock('../pages/Metrics', () => ({ default: () => <div>Metrics Page</div> }))
vi.mock('../pages/Instructions', () => ({ default: () => <div>Instructions Page</div> }))
vi.mock('../pages/About', () => ({ default: () => <div>About Page</div> }))
vi.mock('../pages/DashboardV2', () => ({ default: () => <div>DashboardV2 Page</div> }))

import Layout from './Layout'
import Sidebar from './Sidebar'
import MainContent from './MainContent'

describe('Layout, Sidebar and MainContent', () => {
  it('renders Layout and switches pages via Sidebar', async () => {
    const user = userEvent.setup()
    window.localStorage.clear()

    render(<Layout />)
    expect(screen.getByText('Home Page')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Projects' })[0])
    expect(screen.getByText('ProjectLoad Page')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Metrics' })[0])
    expect(screen.getByText('Metrics Page')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Guide' })[0])
    expect(screen.getByText('Instructions Page')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'About' })[0])
    expect(screen.getByText('About Page')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Dashboard' })[0])
    expect(await screen.findByText('DashboardV2 Page')).toBeInTheDocument()
  })

  it('collapses/expands desktop sidebar and opens/closes mobile drawer', async () => {
    const user = userEvent.setup()
    window.localStorage.clear()

    render(
      <NavigationProvider>
        <Sidebar />
        <MainContent />
      </NavigationProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(window.localStorage.getItem('archev.sidebar.collapsed')).toBe('true')

    await user.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    expect(window.localStorage.getItem('archev.sidebar.collapsed')).toBe('false')

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }))
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }))
    await user.click(screen.getByRole('button', { name: 'Close navigation menu' }))
  })
})
