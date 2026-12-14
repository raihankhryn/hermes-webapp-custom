import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { RootTooltipProvider } from '@/components/ui/tooltip'
import { $shellChoice } from '@/store/shell-variant'

import { SettingsView } from './index'

const { document } = window

afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
  vi.unstubAllGlobals()
  $shellChoice.set(null)
  delete document.documentElement.dataset.hermesDesktopHost
})

function renderSettings(onClose: () => void) {
  return render(
    <MemoryRouter initialEntries={['/settings?tab=about']}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RootTooltipProvider>
          <SettingsView onClose={onClose} />
        </RootTooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>
  )
}

const closeButton = () => screen.queryByRole('button', { name: 'Close settings' })

it('omits the stray floating close button in the redesign while keeping Escape', () => {
  $shellChoice.set(true)
  const close = vi.fn()
  renderSettings(close)

  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
  expect(closeButton()).toBeNull()

  fireEvent.keyDown(window, { key: 'Escape' })
  expect(close).toHaveBeenCalledOnce()
})

it('provides one desktop browser close button and no floating sidebar toggle', () => {
  $shellChoice.set(true)
  document.documentElement.dataset.hermesDesktopHost = 'browser'
  const close = vi.fn()
  renderSettings(close)

  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
  const buttons = screen.getAllByRole('button', { name: 'Close settings' })
  expect(buttons).toHaveLength(1)
  expect(document.querySelector('[data-slot="overlay-nav-toggle"]')).toBeNull()
  fireEvent.click(buttons[0])
  expect(close).toHaveBeenCalledOnce()
})

it('provides a mobile browser close X wired to the existing return callback', () => {
  $shellChoice.set(true)
  document.documentElement.dataset.hermesDesktopHost = 'browser'
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  )
  const close = vi.fn()
  renderSettings(close)

  const buttons = screen.getAllByRole('button', { name: 'Close settings' })
  expect(buttons).toHaveLength(1)
  expect(buttons[0].querySelector('[data-icon="close"], .codicon-close')).not.toBeNull()
  expect(document.querySelector('[data-slot="overlay-nav-toggle"]')).toBeNull()
  fireEvent.click(buttons[0])
  expect(close).toHaveBeenCalledOnce()
})

it('keeps classic’s one close button', () => {
  $shellChoice.set(false)
  document.documentElement.dataset.hermesDesktopHost = 'browser'
  const close = vi.fn()
  renderSettings(close)

  const buttons = screen.getAllByRole('button', { name: 'Close settings' })
  expect(buttons).toHaveLength(1)
  fireEvent.click(buttons[0])
  expect(close).toHaveBeenCalledOnce()
})
