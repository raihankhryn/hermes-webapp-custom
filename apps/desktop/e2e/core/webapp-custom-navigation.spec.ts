import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { expect, test } from '@playwright/test'
import { DISCOVERY_SPLASHES_SEEN, seedUiPreferences } from '../ui-preferences-seed'
import { composer, coreAppEnv, REPO_ROOT, send, webappLaunchLink, withWebapp } from './harness'

test('custom WebApp keeps two chats in desktop tabs and mobile picker with an edge-aligned drawer', async () => {
  test.setTimeout(300_000)
  await withWebapp('custom-navigation', async (sandbox, provider, browser) => {
    seedUiPreferences(sandbox.hermesHome, DISCOVERY_SPLASHES_SEEN, { overwrite: false })
    provider.script('U901-first', [{ text: ['First isolated test reply.'] }])
    provider.script('U902-second', [{ text: ['Second isolated test reply.'] }])
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      hasTouch: true,
      reducedMotion: 'reduce'
    })
    // Start only this disposable home explicitly; a host supervisor must never
    // be asked to start/rebind its production service for a test home.
    const python = process.env.HERMES_E2E_PYTHON || 'python3'
    const env = coreAppEnv(sandbox)
    const gatewayLogs: string[] = []
    const gateway = spawn(python, ['-m', 'hermes_cli.main', 'gateway', 'run', '--no-supervise'], {
      cwd: REPO_ROOT,
      env,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    for (const stream of [gateway.stdout, gateway.stderr])
      stream.on('data', chunk => {
        gatewayLogs.push(String(chunk))
        if (gatewayLogs.length > 30) gatewayLogs.shift()
      })
    try {
      await expect
        .poll(
          () => {
            if (gateway.exitCode !== null) return `exited:${gateway.exitCode}`
            const probe = spawnSync(
              python,
              [
                '-c',
                'import os; from hermes_cli.gateway_runtime import discover_gateway_endpoint; print(discover_gateway_endpoint(os.environ["HERMES_HOME"]).state)'
              ],
              { cwd: REPO_ROOT, env, encoding: 'utf8' }
            )
            return probe.stdout.trim()
          },
          { timeout: 30_000, intervals: [1000] }
        )
        .toBe('ready')
        .catch(error => {
          console.error(
            gatewayLogs
              .join('')
              .replace(/ticket=\S+/g, 'ticket=<redacted>')
              .slice(-4000)
          )
          throw error
        })
      const page = await context.newPage()
      page.setDefaultTimeout(15_000)
      await page.goto(webappLaunchLink(sandbox))
      await expect(composer(page)).toBeVisible({ timeout: 120_000 })
      await send(page, 'U901-first A deliberately long conversation title for narrow mobile headers')
      await expect(page.getByText('First isolated test reply.', { exact: true })).toBeVisible()
      const sidebar = page.locator('.portal-sidebar')
      await sidebar.getByRole('button', { name: 'New chat', exact: true }).click()
      await expect(page.locator('[data-zone-tabstrip] [role="tab"]')).toHaveCount(2)
      await expect(page.locator('[data-zone-tabstrip] [role="tab"][data-active="true"]')).not.toContainText(
        'U901-first'
      )
      await expect(composer(page)).toBeVisible({ timeout: 30_000 })
      await send(page, 'U902-second')
      await expect(page.getByText('Second isolated test reply.', { exact: true })).toBeVisible()
      const tabs = page.locator('[data-zone-tabstrip] [role="tab"]')
      await expect(tabs).toHaveCount(2)
      await tabs.filter({ hasText: 'U901-first' }).click()
      await expect(page.getByText('First isolated test reply.', { exact: true })).toBeVisible()
      await tabs.filter({ hasText: 'U902-second' }).click()
      await expect(page.getByText('Second isolated test reply.', { exact: true })).toBeVisible()
      await expect(page.locator('[data-titlebar-cluster] [data-slot="portal-agent-settings"]')).toHaveCount(0)
      await page.screenshot({ path: test.info().outputPath('desktop-two-chats.png') })
      await page.setViewportSize({ width: 390, height: 844 })
      const leading = page.locator('[data-slot="portal-chat-bar-leading"]')
      const profile = leading.locator('[data-slot="profile-switcher"]')
      await expect(profile).toBeVisible()
      await expect(page.locator('[data-slot="portal-side-panel-toggle"]')).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'View', exact: true })).toHaveCount(0)
      const burgerBox = await leading.locator('[data-slot="portal-compact-nav-toggle"]').boundingBox()
      const profileBox = await profile.boundingBox()
      expect(profileBox!.x).toBeGreaterThanOrEqual(burgerBox!.x + burgerBox!.width)
      const badge = page.locator('[data-slot="compact-tab-count"]')
      await expect(badge).toHaveText('2')
      const badgeStyle = await badge.evaluate(el => {
        const s = getComputedStyle(el)
        const r = el.getBoundingClientRect()
        const p = el.closest('button')!.getBoundingClientRect()
        return {
          display: s.display,
          radius: parseFloat(s.borderRadius),
          centerDelta: Math.abs(r.top + r.height / 2 - p.top - p.height / 2)
        }
      })
      expect(badgeStyle.display).toBe('flex')
      expect(badgeStyle.radius).toBeGreaterThan(0)
      expect(badgeStyle.centerDelta).toBeLessThanOrEqual(1)
      await profile.locator('button').first().click()
      await expect(page.getByRole('menuitemradio').first()).toBeVisible()
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Show chats', exact: true }).click()
      await expect(sidebar).toBeVisible()
      const box = await sidebar.boundingBox()
      expect(box).not.toBeNull()
      expect(box!.x).toBeGreaterThanOrEqual(-1) // Allow fractional transform rounding.
      expect(box!.x).toBeLessThanOrEqual(16)
      expect(box!.x + box!.width).toBeLessThanOrEqual(390)
      await expect(sidebar.getByRole('button', { name: 'Settings', exact: true })).toBeVisible()
      await page.screenshot({ path: test.info().outputPath('mobile-sidebar.png') })
      await sidebar.locator('.portal-session-row').filter({ hasText: 'U901-first' }).click()
      await expect(page.getByText('First isolated test reply.', { exact: true })).toBeVisible()
      await expect(sidebar).not.toBeVisible()
      await page.setViewportSize({ width: 320, height: 640 })
      await expect(profile).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.locator('[data-slot="compact-tab-picker"]').click()
      await expect(page.getByRole('menuitemradio')).toHaveCount(2)
      await page.screenshot({ path: test.info().outputPath('mobile-two-chats.png') })
      await page.getByRole('menuitemradio').filter({ hasText: 'U902-second' }).click()
      await expect(page.getByText('Second isolated test reply.', { exact: true })).toBeVisible()
      await expect(page.locator('[data-titlebar-cluster] [data-slot="portal-agent-settings"]')).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    } finally {
      await context.close()
      if (gateway.exitCode === null) {
        gateway.kill('SIGTERM')
        await once(gateway, 'exit', { signal: AbortSignal.timeout(10_000) }).catch(() => {
          if (gateway.exitCode === null) gateway.kill('SIGKILL')
        })
      }
    }
  })
})
