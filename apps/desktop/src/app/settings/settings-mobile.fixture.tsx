import '@/styles.css'
import '@/app/redesign/tokens/index.css'
import '@/app/redesign/portal-shell.css'
import '@/app/redesign/portal-layout.css'
import '@/app/redesign/portal-pages.css'
import '@/app/redesign/portal-floating.css'
import '@/app/redesign/portal-controls.css'
import '@/app/redesign/portal-typography.css'

import { useStore } from '@nanostores/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'

import { RootTooltipProvider } from '@/components/ui/tooltip'
import { $commandPaletteOpen, $commandPalettePage } from '@/store/command-palette'
import { $shellChoice } from '@/store/shell-variant'

import { CommandPalette } from '../command-palette'

import { $settingsHomeBannerDismissed } from './settings-home'

import { SettingsView } from './index'

// Disposable renderer-only fixture: no gateway, credentials or production records.
const params = new URLSearchParams(location.search)
document.documentElement.className = params.get('theme') ?? 'dark'
document.documentElement.dataset.hermesDesktopHost = params.get('host') ?? 'browser'
// The mounted application shell normally publishes this band for portaled HUDs.
document.documentElement.style.setProperty('--titlebar-band-height', '44px')
$shellChoice.set(true)
$settingsHomeBannerDismissed.set(true)

function Fixture() {
  const navigate = useNavigate()
  const route = useLocation()
  const paletteOpen = useStore($commandPaletteOpen)
  const palettePage = useStore($commandPalettePage)
  return (
    <>
      <CommandPalette />
      {route.pathname === '/settings' ? (
        <SettingsView onClose={() => void navigate('/fixture-return')} />
      ) : (
        <output>Returned to previous conversation</output>
      )}
      <output data-testid="palette-state" hidden>{`${paletteOpen}:${palettePage}`}</output>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <MemoryRouter initialEntries={['/settings']}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RootTooltipProvider>
        <Fixture />
      </RootTooltipProvider>
    </QueryClientProvider>
  </MemoryRouter>
)
