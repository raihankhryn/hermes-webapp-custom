// Real Chromium + real PaneTab components; no gateway or account data.
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true, args: ['--no-sandbox'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 500 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('http://127.0.0.1:5174/tab-style-fixture.html')
  await page.locator('[data-zone-pane="workspace"] [role="tab"]').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  const appearance = tab => tab.evaluate(el => {
    const s = getComputedStyle(el)
    return Object.fromEntries(['height', 'borderRadius', 'boxShadow', 'backgroundColor', 'color', 'fontSize', 'fontWeight', 'paddingInlineStart'].map(k => [k, s[k]]))
  })
  for (const theme of ['dark', 'light']) {
    await page.evaluate(theme => document.documentElement.className = theme, theme)
    const donor = page.locator('[data-zone-pane="preview"] [role="tab"]')
    for (const kind of ['workspace', 'session-tile:fixture']) {
      const tabs = page.locator(`[data-zone-pane="${kind}"] [role="tab"]`)
      await page.mouse.move(1400, 450)
      assert.deepEqual(await appearance(tabs.nth(0)), await appearance(donor.nth(0)), `${theme} active ${kind}`)
      assert.equal((await tabs.nth(0).boundingBox()).width, (await donor.nth(0).boundingBox()).width, `${theme} content-sized ${kind}`)
      assert.deepEqual(await appearance(tabs.nth(1)), await appearance(donor.nth(1)), `${theme} inactive ${kind}`)
      await tabs.nth(1).hover()
      const hovered = await appearance(tabs.nth(1))
      await donor.nth(1).hover()
      assert.deepEqual(hovered, await appearance(donor.nth(1)), `${theme} hover ${kind}`)
    }
    const lone = await appearance(page.locator('.portal-session-tab-title'))
    const active = await appearance(donor.nth(0))
    for (const key of ['height', 'borderRadius', 'boxShadow', 'backgroundColor', 'fontSize', 'fontWeight']) assert.equal(lone[key], active[key], `${theme} lone ${key}`)
    if (process.env.TAB_EVIDENCE_DIR) await page.screenshot({ path: `${process.env.TAB_EVIDENCE_DIR}/${theme}-desktop.png` })
  }
  const tabs = page.locator('[data-zone-pane="workspace"] [role="tab"]')
  await tabs.nth(1).click()
  assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true')
  await tabs.nth(0).focus()
  await page.keyboard.press('Enter')
  assert.equal(await tabs.nth(0).getAttribute('aria-selected'), 'true')
  await page.keyboard.press('Delete')
  assert.equal(await tabs.count(), 1)
  await page.setViewportSize({ width: 390, height: 500 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  await page.screenshot({ path: process.env.TAB_SCREENSHOT || '/opt/data/profiles/devops/cache/scratch/tab-style.png' })
  assert.deepEqual(errors, [])
  console.log('PASS: dark/light active, inactive, hover, lone title; click, keyboard activation/close; narrow overflow; no page errors')
} finally { await browser.close() }
