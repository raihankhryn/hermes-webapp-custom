import { Moon, Sun } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tooltip'
import { isBrowserHostedDesktop } from '@/lib/platform'
import { useTheme } from '@/themes/context'

/** A direct door to the same per-profile appearance used by Settings. */
export function BrowserThemeControl() {
  const { renderedMode, setMode } = useTheme()

  if (!isBrowserHostedDesktop()) {
    return null
  }

  const nextMode = renderedMode === 'dark' ? 'light' : 'dark'
  const label = `Switch to ${nextMode} mode`

  return (
    <Tip label={label}>
      <Button
        aria-label={label}
        className="portal-nav-row w-full justify-start"
        onClick={() => setMode(nextMode)}
        size="sm"
        type="button"
        variant="ghost"
      >
        {nextMode === 'light' ? (
          <Sun aria-hidden data-theme-icon="sun" size={16} />
        ) : (
          <Moon aria-hidden data-theme-icon="moon" size={16} />
        )}
        <span>{nextMode === 'light' ? 'Light mode' : 'Dark mode'}</span>
      </Button>
    </Tip>
  )
}
