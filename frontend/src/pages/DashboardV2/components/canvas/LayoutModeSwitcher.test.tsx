import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import LayoutModeSwitcher from './LayoutModeSwitcher'

describe('LayoutModeSwitcher', () => {
  it('switches modes, opens display options popover, toggles lines/module/vibration and triggers search/reset', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const onLineVisibilityChange = vi.fn()
    const onVibrationChange = vi.fn()
    const onSelectedModuleChange = vi.fn()
    const onOpenSearch = vi.fn()
    const onResetCamera = vi.fn()

    render(
      <LayoutModeSwitcher
        mode="concentric"
        onChange={onChange}
        lineVisibility="auto"
        onLineVisibilityChange={onLineVisibilityChange}
        vibrationEnabled={true}
        onVibrationChange={onVibrationChange}
        availableModules={[
          { key: 'orders', label: 'orders', count: 5 },
          { key: 'billing', label: 'billing', count: 3 },
        ]}
        selectedModule={null}
        onSelectedModuleChange={onSelectedModuleChange}
        onOpenSearch={onOpenSearch}
        onResetCamera={onResetCamera}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Code City' }))
    expect(onChange).toHaveBeenCalledWith('codeCity')

    // Open options popover
    const optionsBtn = screen.getByRole('button', { name: /Display options/i })
    await user.click(optionsBtn)

    await user.click(screen.getByRole('button', { name: 'Violations' }))
    expect(onLineVisibilityChange).toHaveBeenCalledWith('violations')

    await user.click(screen.getByRole('button', { name: 'All' }))
    expect(onLineVisibilityChange).toHaveBeenCalledWith('all')

    const moduleSelect = screen.getByRole('combobox')
    await user.selectOptions(moduleSelect, 'orders')
    expect(onSelectedModuleChange).toHaveBeenCalledWith('orders')

    const vibrationToggle = screen.getByRole('switch')
    await user.click(vibrationToggle)
    expect(onVibrationChange).toHaveBeenCalledWith(false)

    // Close via Escape
    fireEvent.keyDown(window, { key: 'Escape' })

    // Reopen and close via outside mousedown
    await user.click(optionsBtn)
    fireEvent.mouseDown(document.body)

    await user.click(screen.getByRole('button', { name: /Search/i }))
    expect(onOpenSearch).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: /Reset camera/i }))
    expect(onResetCamera).toHaveBeenCalledTimes(1)
  })
})
