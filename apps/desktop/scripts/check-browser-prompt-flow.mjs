import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const origin = process.env.BUBBLES_FIXTURE_ORIGIN ?? 'http://127.0.0.1:5175'
const evidence = process.env.BUBBLES_EVIDENCE_DIR
if (evidence) mkdirSync(evidence, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true, args: ['--no-sandbox'] })
const results = []
try {
  for (const touch of [false, true]) {
    for (const width of touch ? [320, 390, 428] : [1440]) {
      for (const theme of ['dark', 'light']) {
        const context = await browser.newContext({ hasTouch: touch, viewport: { width, height: 844 }, reducedMotion: 'reduce' })
        await context.addInitScript(() => {
          localStorage.setItem('hermes.desktop.promptPinned', 'true')
          localStorage.setItem('hermes.desktop.agentShell.v1', 'true')
        })
        const page = await context.newPage()
        page.setDefaultTimeout(120000)
        const errors = []
        page.on('pageerror', e => errors.push(e.message))
        await page.goto(`${origin}/mobile-bubbles-fixture.html?shell=redesign&scroll=1&theme=${theme}`, { waitUntil: 'domcontentloaded' })
        const prompt = page.locator('[data-slot="aui_user-message-root"]').first()
        await prompt.waitFor()
        await page.evaluate(() => document.fonts.ready)
        const geometry = await page.evaluate(async () => {
          const viewport = document.querySelector('[data-slot="aui_thread-viewport"]')
          const prompts = [...document.querySelectorAll('[data-slot="aui_user-message-root"]')]
          const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          const sample = () => ({ scrollTop: viewport.scrollTop, y: prompts[0].getBoundingClientRect().top })
          viewport.scrollTop = 0
          viewport.dispatchEvent(new Event('scroll'))
          await frame()
          const start = sample()
          viewport.scrollTop = 400
          viewport.dispatchEvent(new Event('scroll'))
          await frame()
          const down = sample()
          viewport.scrollTop = 180
          viewport.dispatchEvent(new Event('scroll'))
          await frame()
          const up = sample()
          return { start, down, up, positions: prompts.map(p => getComputedStyle(p).position), pinButtons: document.querySelectorAll('[data-slot="aui_user-touch-pin"],[data-slot="aui_user-prompt-pin"]').length, clamps: document.querySelectorAll('.sticky-human-clamp').length, overflow: document.documentElement.scrollWidth > innerWidth }
        })
        assert.ok(geometry.positions.every(p => p !== 'sticky' && p !== 'fixed'), JSON.stringify(geometry))
        assert.ok(Math.abs((geometry.start.y - geometry.down.y) - (geometry.down.scrollTop - geometry.start.scrollTop)) < 3, `prompt must scroll up by the real viewport delta: ${JSON.stringify(geometry)}`)
        assert.ok(Math.abs((geometry.up.y - geometry.down.y) - (geometry.down.scrollTop - geometry.up.scrollTop)) < 3, `prompt must scroll back without sticking: ${JSON.stringify(geometry)}`)
        assert.ok(geometry.down.scrollTop >= 350, 'fixture must really scroll')
        assert.equal(geometry.pinButtons, 0)
        assert.equal(geometry.clamps, 0)
        assert.equal(geometry.overflow, false)
        assert.deepEqual(errors, [])
        if (evidence) await page.screenshot({ path: `${evidence}/flow-${theme}-${width}.png` })
        results.push({ theme, width, touch, ...geometry })
        await context.close()
      }
    }
  }
  console.log(JSON.stringify(results, null, 2))
  console.log(`PASS normal-flow scroll in ${results.length} real-browser cases, including saved pinned preference`)
} finally {
  await browser.close()
}
