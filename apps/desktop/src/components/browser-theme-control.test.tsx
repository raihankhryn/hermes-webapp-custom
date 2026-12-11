import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { RootTooltipProvider } from '@/components/ui/tooltip'
import { modePref, ThemeProvider, useTheme } from '@/themes/context'

import { BrowserThemeControl } from './browser-theme-control'

function Appearance() {
  const { mode, resolvedMode } = useTheme()

  return (
    <output aria-label="Appearance">
      {mode}:{resolvedMode}
    </output>
  )
}

function mount() {
  return render(
    <ThemeProvider>
      <RootTooltipProvider>
        <BrowserThemeControl />
      </RootTooltipProvider>
      <Appearance />
    </ThemeProvider>
  )
}

beforeEach(() => {
  window.localStorage.clear()
  window.document.documentElement.dataset.hermesDesktopHost = 'browser'
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.localStorage.clear()
  delete window.document.documentElement.dataset.hermesDesktopHost
})

it('starts a fresh browser in dark mode without persisting an unchosen preference', () => {
  mount()
  expect(screen.getByLabelText('Appearance').textContent).toBe('dark:dark')
  expect(screen.getAllByRole('button')).toHaveLength(1)
  const toggle = screen.getByRole('button', { name: 'Switch to light mode' })
  expect(toggle.textContent).toBe('Light mode')
  expect(toggle.querySelector('svg[data-theme-icon="sun"] path')).toBeTruthy()
  expect(window.document.documentElement.dataset.hermesMode).toBe('dark')
  expect(window.localStorage.getItem('hermes-desktop-mode-v1')).toBeNull()
})

it('toggles the real per-profile preference only when activated', () => {
  mount()
  expect(window.localStorage.getItem('hermes-desktop-profile-modes-v1')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }))
  expect(
    screen.getByRole('button', { name: 'Switch to dark mode' }).querySelector('svg[data-theme-icon="moon"]')
  ).toBeTruthy()
  expect(screen.getByLabelText('Appearance').textContent).toBe('light:light')
  expect(modePref.resolve('default')).toBe('light')
  fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
  expect(screen.getByLabelText('Appearance').textContent).toBe('dark:dark')
  expect(modePref.resolve('default')).toBe('dark')
})

it.each(['light', 'system'] as const)('preserves saved global %s on browser reload', mode => {
  window.localStorage.setItem('hermes-desktop-mode-v1', mode)
  const first = mount()
  expect(screen.getByLabelText('Appearance').textContent).toBe(`${mode}:light`)
  first.unmount()
  mount()
  expect(screen.getByLabelText('Appearance').textContent).toBe(`${mode}:light`)
  expect(window.localStorage.getItem('hermes-desktop-mode-v1')).toBe(mode)
})

it.each(['light', 'system'] as const)('preserves a saved profile %s instead of the browser default', mode => {
  window.localStorage.setItem('hermes-desktop-profile-modes-v1', JSON.stringify({ default: mode }))
  mount()
  expect(screen.getByLabelText('Appearance').textContent).toBe(`${mode}:light`)
  expect(window.localStorage.getItem('hermes-desktop-profile-modes-v1')).toBe(JSON.stringify({ default: mode }))
})

it.each([false, true])('uses the rendered System appearance when OS dark is %s', dark => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      media: query,
      matches: query === '(prefers-color-scheme: dark)' && dark,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }))
  )
  window.localStorage.setItem('hermes-desktop-mode-v1', 'system')
  mount()
  expect(screen.getByLabelText('Appearance').textContent).toBe(`system:${dark ? 'dark' : 'light'}`)
  expect(window.localStorage.getItem('hermes-desktop-profile-modes-v1')).toBeNull()
  expect(window.localStorage.getItem('hermes-desktop-mode-v1')).toBe('system')
  const next = dark ? 'light' : 'dark'
  const toggle = screen.getByRole('button', { name: `Switch to ${next} mode` })
  expect(toggle.querySelector(`svg[data-theme-icon="${dark ? 'sun' : 'moon'}"]`)).toBeTruthy()
  fireEvent.click(toggle)
  expect(screen.getByLabelText('Appearance').textContent).toBe(`${next}:${next}`)
  expect(modePref.resolve('default')).toBe(next)
})

it('explains the icon action with the shared tooltip', async () => {
  mount()
  fireEvent.pointerMove(screen.getByRole('button', { name: 'Switch to light mode' }), { pointerType: 'mouse' })
  expect(await screen.findByRole('tooltip', { name: 'Switch to light mode' })).toBeTruthy()
})

it('keeps fresh native Desktop on System and hides browser controls', () => {
  delete window.document.documentElement.dataset.hermesDesktopHost
  mount()
  expect(screen.getByLabelText('Appearance').textContent).toBe('system:light')
  expect(screen.queryByRole('group', { name: 'Color mode' })).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
  expect(window.localStorage.getItem('hermes-desktop-mode-v1')).toBeNull()
})
