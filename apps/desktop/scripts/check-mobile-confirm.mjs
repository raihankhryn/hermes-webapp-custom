// Real ConfirmDialog + full production styles; synthetic callbacks only.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

import { chromium } from '@playwright/test'

const origin = process.env.CONFIRM_FIXTURE_ORIGIN ?? 'http://127.0.0.1:5174'
const evidence = process.env.CONFIRM_EVIDENCE_DIR
if (evidence) mkdirSync(evidence, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  headless: true,
  args: ['--no-sandbox']
})
const context = await browser.newContext({ reducedMotion: 'reduce', hasTouch: true })
const page = await context.newPage()
page.setDefaultTimeout(60_000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
let cases = 0
async function open({ width = 390, height = 844, theme = 'dark', host = 'browser', extra = '' } = {}) {
  await page.setViewportSize({ width, height })
  await page.goto(`${origin}/mobile-confirm-fixture.html?shell=redesign&theme=${theme}&host=${host}${extra}`)
  await page.getByRole('button', { name: 'Open delete', exact: true }).click()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click({ trial: true })
  await page.evaluate(() => document.fonts.ready)
}
async function geometry() {
  return page.getByRole('dialog').evaluate(dialog => {
    const rect = dialog.getBoundingClientRect()
    const description = dialog.querySelector('[data-slot=dialog-description]').getBoundingClientRect()
    const buttons = [...dialog.querySelectorAll('[data-slot=dialog-footer] button')].map(b => {
      const r = b.getBoundingClientRect()
      return { text: b.textContent, x: r.x, y: r.y, right: r.right, bottom: r.bottom, height: r.height }
    })
    return {
      x: rect.x,
      y: rect.y,
      right: rect.right,
      bottom: rect.bottom,
      height: rect.height,
      viewport: { width: innerWidth, height: innerHeight },
      descriptionBottom: description.bottom,
      buttons
    }
  })
}
try {
  for (const kind of ['chat', 'project']) {
    for (const theme of ['dark', 'light']) {
      for (const [width, height] of [
        [390, 844],
        [320, 568],
        [428, 926],
        [568, 320]
      ]) {
        await open({ width, height, theme, extra: `&kind=${kind}` })
        const g = await geometry()
        if (evidence) await page.screenshot({ path: `${evidence}/${kind}-${theme}-${width}x${height}.png` })
        assert.ok(
          g.height < Math.min(400, height - 24),
          `confirmation must be content-sized, not fullscreen: ${JSON.stringify(g)}`
        )
        assert.ok(
          g.x >= 15 && g.right <= width - 15 && g.y >= 11 && g.bottom <= height - 11,
          `viewport margins: ${JSON.stringify(g)}`
        )
        const [cancel, remove] = g.buttons
        assert.equal(cancel.text, 'Cancel')
        assert.equal(remove.text, 'Delete')
        assert.ok(
          Math.abs(cancel.y - remove.y) <= 1 && cancel.x < remove.x,
          'Cancel and Delete form one safe left-to-right action row'
        )
        assert.ok(
          g.buttons.every(b => b.height >= 44 && b.bottom <= g.bottom && b.x >= g.x && b.right <= g.right),
          'reachable 44px actions'
        )
        assert.ok(cancel.y - g.descriptionBottom < 56, 'no large empty block before actions')
        assert.equal(
          await page.getByRole('button', { name: 'Cancel', exact: true }).evaluate(b => b === document.activeElement),
          true
        )
        await page.keyboard.press('Enter')
        await page.getByRole('dialog').waitFor({ state: 'hidden' })
        assert.equal(await page.getByLabel('Synthetic delete calls').textContent(), '0')
        cases++
      }
    }
  }
  await open({ extra: '&long=1&error=1' })
  let g = await geometry()
  assert.ok(g.y >= 11 && g.bottom <= g.viewport.height - 11, 'long description stays in viewport')
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByText('Synthetic delete failed', { exact: true }).waitFor()
  g = await geometry()
  assert.ok(
    g.buttons.every(b => b.bottom <= g.viewport.height && b.x >= 0),
    'failure actions remain reachable'
  )
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.equal(await page.getByLabel('Synthetic delete calls').textContent(), '1')
  cases++
  await open({ width: 1440, height: 900 })
  g = await geometry()
  assert.ok(g.height < 400 && g.y > 100, 'desktop confirmation remains compact and centered')
  cases++
  await open({ host: 'native' })
  g = await geometry()
  assert.ok(Math.abs(g.height - g.viewport.height) < 2, 'native compact dialog policy is not changed')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  cases++
  await page.goto(`${origin}/mobile-confirm-fixture.html?shell=redesign`)
  await page.getByRole('button', { name: 'Open form', exact: true }).click()
  assert.ok(
    (await page.getByRole('dialog').boundingBox()).height >= 840,
    'ordinary mobile forms retain their full-height layout'
  )
  cases++
  assert.deepEqual(errors, [])
  console.log(
    JSON.stringify({
      passed_cases: cases,
      compact_dark_light_portrait_landscape: true,
      long_title_error: true,
      cancel_enter_safe: true,
      native_and_form_preserved: true,
      page_errors: errors.length
    })
  )
} finally {
  await browser.close()
}
