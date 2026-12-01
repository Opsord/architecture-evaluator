import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NavigationProvider, useNavigation } from './NavigationContext'

describe('NavigationContext', () => {
  it('throws when used outside NavigationProvider', () => {
    expect(() => renderHook(() => useNavigation())).toThrow(
      'useNavigation must be used within a NavigationProvider',
    )
  })

  it('manages currentPage and focusedClassId transitions', () => {
    const { result } = renderHook(() => useNavigation(), {
      wrapper: NavigationProvider,
    })

    expect(result.current.currentPage).toBe('home')
    expect(result.current.focusedClassId).toBeNull()

    act(() => {
      result.current.setCurrentPage('metrics')
    })
    expect(result.current.currentPage).toBe('metrics')

    act(() => {
      result.current.openClassInDashboard('com.demo.UserService')
    })
    expect(result.current.currentPage).toBe('dashboard')
    expect(result.current.focusedClassId).toBe('com.demo.UserService')

    act(() => {
      result.current.clearFocusedClassId()
    })
    expect(result.current.focusedClassId).toBeNull()
  })
})
