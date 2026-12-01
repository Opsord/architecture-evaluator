import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ProjectSwitcherPill from './ProjectSwitcherPill'

describe('ProjectSwitcherPill', () => {
  const savedProjects = [
    { id: 'p1', name: 'Acme Shop', classCount: 12, savedAt: 200, isSample: true },
    { id: 'p2', name: 'Billing API', classCount: 8, savedAt: 100 },
  ]

  it('opens dropdown, selects project, removes project, triggers actions and closes on Escape/outside click', async () => {
    const user = userEvent.setup()
    const onSelectProject = vi.fn()
    const onRemoveProject = vi.fn()
    const onAnalyzeNew = vi.fn()
    const onOpenInstructions = vi.fn()

    render(
      <ProjectSwitcherPill
        projectName="Acme Shop"
        classCount={12}
        activeProjectId="p1"
        savedProjects={savedProjects}
        onSelectProject={onSelectProject}
        onRemoveProject={onRemoveProject}
        onAnalyzeNew={onAnalyzeNew}
        onOpenInstructions={onOpenInstructions}
      />,
    )

    const trigger = screen.getByRole('button', { name: /Acme Shop/i })
    await user.click(trigger)
    expect(screen.getByRole('dialog', { name: 'Saved projects' })).toBeInTheDocument()

    await user.click(screen.getByText('Billing API'))
    expect(onSelectProject).toHaveBeenCalledWith('p2')

    // Reopen and remove Billing API
    await user.click(trigger)
    await user.click(screen.getByRole('button', { name: /Remove Billing API/i }))
    expect(onRemoveProject).toHaveBeenCalledWith('p2')

    // Click Analyze new
    await user.click(screen.getByRole('button', { name: /Analyze|New|Projects/i }))
    expect(onAnalyzeNew).toHaveBeenCalledTimes(1)

    // Reopen and close via Escape
    await user.click(trigger)
    expect(screen.getByRole('dialog', { name: 'Saved projects' })).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Saved projects' })).not.toBeInTheDocument()

    // Reopen and close via outside mousedown
    await user.click(trigger)
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('dialog', { name: 'Saved projects' })).not.toBeInTheDocument()
  })
})
