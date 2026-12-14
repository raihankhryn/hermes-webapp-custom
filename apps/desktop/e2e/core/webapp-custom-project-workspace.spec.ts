import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { expect, test } from '@playwright/test'

import { composer, coreAppEnv, REPO_ROOT, webappLaunchLink, withWebapp } from './harness'

// Real compiled browser -> authenticated local transport -> native registry -> filesystem.
// All state belongs to this disposable sandbox; no production or paid model calls.
test('custom WebApp creates a name-only project with a durable server-owned primary folder', async () => {
  test.setTimeout(240_000)
  await withWebapp('custom-project-workspace', async (sandbox, _provider, browser) => {
    const root = path.join(sandbox.home, 'workspaces')
    fs.mkdirSync(root)
    const configPath = path.join(sandbox.hermesHome, 'config.yaml')
    const config = fs.readFileSync(configPath, 'utf8')
    expect(config).toContain('\nwebapp:\n')
    fs.writeFileSync(
      configPath,
      config.replace('\nwebapp:\n', `\nwebapp:\n  project_workspace_root: ${JSON.stringify(root)}\n`)
    )
    const python = process.env.HERMES_E2E_PYTHON || 'python3'
    const env = coreAppEnv(sandbox)
    const gateway = spawn(python, ['-m', 'hermes_cli.main', 'gateway', 'run', '--no-supervise'], {
      cwd: REPO_ROOT,
      env,
      stdio: ['ignore', 'ignore', 'ignore']
    })
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    try {
      await expect
        .poll(
          () => {
            if (gateway.exitCode !== null) {
              return `exited:${gateway.exitCode}`
            }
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
      const page = await context.newPage()
      page.setDefaultTimeout(15_000)
      await page.goto(webappLaunchLink(sandbox))
      await expect(composer(page)).toBeVisible({ timeout: 120_000 })
      const sidebar = page.locator('.portal-sidebar')
      const verifyHierarchy = async () => {
        const projectAction = sidebar.getByRole('button', { name: 'New project', exact: true })
        const chatAction = sidebar.getByRole('button', { name: 'New chat', exact: true })
        await expect(projectAction).toHaveCount(1)
        await expect(projectAction).toBeVisible()
        await expect(chatAction).toBeVisible()
        // A mounted underlying sidebar is not proof that the startup overlay is gone.
        await projectAction.click({ trial: true })
        await page.mouse.move(0, 0)
        const projectBox = await projectAction.boundingBox()
        const chatBox = await chatAction.boundingBox()
        expect(projectBox!.y + projectBox!.height).toBeLessThanOrEqual(chatBox!.y + 1)
        const appearance = await projectAction.evaluate(button => {
          const chat = document.querySelector('.portal-new-session-main')!
          const primary = getComputedStyle(button)
          return {
            projectBeforeChat: !!(button.compareDocumentPosition(chat) & Node.DOCUMENT_POSITION_FOLLOWING),
            projectBackground: primary.backgroundColor,
            chatBackground: getComputedStyle(chat.parentElement!).backgroundColor,
            projectWeight: Number(primary.fontWeight),
            chatWeight: Number(getComputedStyle(chat).fontWeight)
          }
        })
        expect(appearance.projectBeforeChat).toBe(true)
        expect(appearance.projectBackground).not.toBe(appearance.chatBackground)
        expect(appearance.projectWeight).toBeGreaterThan(appearance.chatWeight)
      }
      await verifyHierarchy()
      await page.screenshot({ path: test.info().outputPath('desktop-project-first-sidebar.png') })
      await sidebar.getByRole('button', { name: 'New project', exact: true }).click()
      const dialog = page.locator('[data-slot="portal-create-project-dialog"]')
      await expect(dialog).toBeVisible()
      await expect(dialog.getByRole('textbox')).toHaveCount(1)
      await expect(dialog.locator('[data-slot="portal-create-project-folder"]')).toHaveCount(0)
      await dialog.getByRole('textbox').fill('Workspace Alpha')
      await page.screenshot({ path: test.info().outputPath('desktop-name-only-project.png') })
      await dialog.getByRole('button', { name: 'Create project', exact: true }).click()
      await expect(dialog).toHaveCount(0)
      const target = path.join(root, 'Workspace Alpha')
      expect(fs.statSync(target).isDirectory()).toBe(true)
      expect(fs.statSync(target).mode & 0o777).toBe(0o700)
      const database = new DatabaseSync(path.join(sandbox.hermesHome, 'projects.db'), { readOnly: true })
      try {
        const project = database.prepare('SELECT id, primary_path FROM projects WHERE name=?').get('Workspace Alpha')!
        expect(project.primary_path).toBe(target)
        expect(
          database.prepare('SELECT path, is_primary FROM project_folders WHERE project_id=?').get(project.id)
        ).toEqual({ path: target, is_primary: 1 })
      } finally {
        database.close()
      }
      await page.reload()
      await expect(
        sidebar.locator('[data-slot="portal-project-item"]').filter({ hasText: 'Workspace Alpha' })
      ).toBeVisible({ timeout: 60_000 })
      await page.setViewportSize({ width: 390, height: 844 })
      await page.getByRole('button', { name: 'Show chats', exact: true }).click()
      await verifyHierarchy()
      await page.screenshot({ path: test.info().outputPath('mobile-project-first-sidebar.png') })
      const projectRow = sidebar.locator('[data-slot="portal-project-item"]').filter({ hasText: 'Workspace Alpha' })
      await projectRow.hover()
      await projectRow.locator('.portal-project-menu-trigger').click()
      await page.getByRole('menuitem', { name: /^Delete/ }).click()
      const confirmation = page.getByRole('dialog', { name: /^Delete/ })
      await expect(confirmation).toBeVisible()
      await expect(confirmation).toContainText('Files, git repos, and worktrees stay untouched.')
      const confirmationBox = await confirmation.boundingBox()
      expect(confirmationBox!.height).toBeLessThan(400)
      expect(confirmationBox!.x).toBeGreaterThanOrEqual(15)
      expect(confirmationBox!.x + confirmationBox!.width).toBeLessThanOrEqual(375)
      const cancel = confirmation.getByRole('button', { name: 'Cancel', exact: true })
      const remove = confirmation.getByRole('button', { name: 'Delete', exact: true })
      await expect(cancel).toBeFocused()
      const cancelBox = await cancel.boundingBox()
      const removeBox = await remove.boundingBox()
      expect(Math.abs(cancelBox!.y - removeBox!.y)).toBeLessThanOrEqual(1)
      expect(cancelBox!.height).toBeGreaterThanOrEqual(44)
      expect(removeBox!.height).toBeGreaterThanOrEqual(44)
      await page.screenshot({ path: test.info().outputPath('mobile-project-delete-confirmation.png') })
      await cancel.click()
      await expect(confirmation).toHaveCount(0)
      if (!(await sidebar.isVisible())) {
        await page.getByRole('button', { name: 'Show chats', exact: true }).click()
      }
      await expect(projectRow).toBeVisible()
      expect(fs.statSync(target).isDirectory()).toBe(true)
      await sidebar.getByRole('button', { name: 'New project', exact: true }).click()
      await expect(dialog.getByRole('textbox')).toHaveCount(1)
      await dialog.getByRole('textbox').fill('Workspace Alpha')
      await expect(dialog.getByRole('button', { name: 'Create project', exact: true })).toBeDisabled()
      await expect(dialog).toBeVisible()
      expect(fs.readdirSync(root)).toEqual(['Workspace Alpha'])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.screenshot({ path: test.info().outputPath('mobile-name-only-project.png') })
    } finally {
      await context.close()
      if (gateway.exitCode === null) {
        gateway.kill('SIGTERM')
        await once(gateway, 'exit', { signal: AbortSignal.timeout(10_000) }).catch(() => {
          if (gateway.exitCode === null) {
            gateway.kill('SIGKILL')
          }
        })
      }
    }
  })
})
