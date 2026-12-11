import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { RootTooltipProvider } from '@/components/ui/tooltip'
import { $inboxAvailable } from '@/store/inbox'
import { modePref, ThemeProvider } from '@/themes/context'

import { SimplifiedGlobalNav } from './simplified-global-nav'

afterEach(() => {
  cleanup()
  $inboxAvailable.set(false)
  delete window.document.documentElement.dataset.hermesDesktopHost
  window.localStorage.clear()
})

it('offers one persistent appearance icon without opening More', () => {
  window.document.documentElement.dataset.hermesDesktopHost = 'browser'
  window.localStorage.clear()
  const mount = () =>
    render(
      <ThemeProvider>
        <MemoryRouter>
          <RootTooltipProvider>
            <SimplifiedGlobalNav onNavigate={() => {}} unified />
          </RootTooltipProvider>
        </MemoryRouter>
      </ThemeProvider>
    )
  const first = mount()
  expect(screen.getByText('More').closest('details')?.open).toBe(false)
  for (const mode of ['light', 'dark'] as const) {
    const control = screen.getByRole('button', { name: `Switch to ${mode} mode` })
    expect(control.closest('details')).toBeNull()
    expect(control.textContent).toBe(`${mode === 'light' ? 'Light' : 'Dark'} mode`)
    expect(control.compareDocumentPosition(screen.getByText('More')) & window.Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      window.Node.DOCUMENT_POSITION_FOLLOWING
    )
    fireEvent.click(control)
    expect(modePref.resolve('default')).toBe(mode)
    expect(window.document.documentElement.dataset.hermesMode).toBe(mode)
  }
  expect(screen.queryByRole('button', { name: /^(Light|Dark|System)$/ })).toBeNull()
  first.unmount()
  mount()
  expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeTruthy()
})

it('puts secondary destinations behind More while retaining settings and the real footer', () => {
  $inboxAvailable.set(true)
  const navigate = vi.fn()
  render(
    <MemoryRouter>
      <RootTooltipProvider>
        <SimplifiedGlobalNav footer={<button>Notifications</button>} onNavigate={navigate} unified />
      </RootTooltipProvider>
    </MemoryRouter>
  )
  const more = screen.getByText('More')
  expect(more.closest('details')?.open).toBe(false)
  expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy()
  fireEvent.click(more)
  expect(more.closest('details')?.open).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Hermes Market' }))
  expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ route: '/capabilities' }))
  expect(screen.queryByRole('separator', { name: /Resize/ })).toBeNull()
})
