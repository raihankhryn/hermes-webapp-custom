import { useStore } from '@nanostores/react'
import { computed } from 'nanostores'

import { type Codec, persistentAtom } from '@/lib/persisted'
import { isBrowserHostedDesktop } from '@/lib/platform'

import { $portalShell } from './shell-variant'

// Only an explicit 'false' unpins: a missing or foreign value keeps the default (pinned).
const pinnedCodec: Codec<boolean> = { decode: raw => raw !== 'false', encode: value => String(value) }

/** Whether a prompt pins to the top of the transcript while its reply scrolls under it. On by
 *  default. The prompt's own pin button (thread/user-message.tsx) flips it. Stored in this
 *  renderer's localStorage, so it is per app/browser origin: not a machine-wide UI preference
 *  (`lib/ui-preferences/keys.ts` does not list it), so unpinning on a phone leaves the desktop
 *  app's prompts pinned, and not per Hermes profile. */
export const $promptPinned = persistentAtom('hermes.desktop.promptPinned', true, pinnedCodec)

/** Native pin preference. Browser presentation opts out in usePromptPinActive so host bootstrap
 * and fixture host changes do not become an untracked dependency of this computed store. */
export const $promptPinActive = computed([$promptPinned, $portalShell], (pinned, portal) => pinned || !portal)

/** Browser prompts always scroll with their turn, even with a previously saved pin. The same
 * resolved value disables sticky positioning, prompt clamping and the scroll clip together. */
export function usePromptPinActive(): boolean {
  const pinned = useStore($promptPinActive)

  return !isBrowserHostedDesktop() && pinned
}

export function togglePromptPinned(): void {
  $promptPinned.set(!$promptPinned.get())
}