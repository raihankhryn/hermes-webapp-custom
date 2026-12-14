import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const origin = process.env.SETTINGS_FIXTURE_ORIGIN ?? 'http://127.0.0.1:5174'
const evidence = process.env.SETTINGS_EVIDENCE_DIR
if (evidence) mkdirSync(evidence, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
})
const errors = []
let cases = 0
try {
  for (const theme of ['dark', 'light']) {
    for (const width of [320, 390, 428, 768, 1440]) {
      const context = await browser.newContext({
        hasTouch: width < 640,
        reducedMotion: 'reduce',
        viewport: { width, height: 844 }
      })
      const page = await context.newPage()
      page.setDefaultTimeout(60_000)
      page.on('pageerror', error => errors.push(error.message))
      const url = `${origin}/settings-mobile-fixture.html?theme=${theme}`
      await page.goto(url, { waitUntil: 'domcontentloaded' })
      const search = page.getByRole('button', { name: 'Search settings', exact: true })
      await search.click({ trial: true })
      await page.evaluate(() => document.fonts.ready)
      const g = await search.evaluate(button => {
        const r = button.getBoundingClientRect()
        const label = button.querySelector('.settings-home-search-label')
        return {
          width: r.width,
          height: r.height,
          x: r.x,
          right: r.right,
          labelDisplay: getComputedStyle(label).display,
          labelWidth: label.getBoundingClientRect().width
        }
      })
      assert.notEqual(g.labelDisplay, 'none', `search must retain its placeholder: ${JSON.stringify(g)}`)
      assert.ok(g.width >= 200 && g.labelWidth > 100 && g.x >= 0 && g.right <= width, JSON.stringify(g))
      if (width < 640) assert.ok(g.height >= 44, JSON.stringify(g))
      const close = page.getByRole('button', { name: 'Close settings', exact: true })
      assert.equal(await close.count(), 1)
      await close.click({ trial: true })
      const c = await close.boundingBox()
      assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.width <= width && c.y + c.height <= 844, JSON.stringify(c))
      assert.equal(await page.locator('[data-slot="overlay-nav-toggle"]').count(), 0)
      const heading = await page.getByRole('heading', { name: 'Settings', exact: true }).boundingBox()
      if (width < 640) {
        assert.ok(c.width >= 44 && c.height >= 44, JSON.stringify(c))
        assert.ok(heading.y >= c.y + c.height + 8, `heading clears close row: ${JSON.stringify({ heading, close: c })}`)
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      if (evidence) await page.screenshot({ path: `${evidence}/${theme}-${width}.png` })
      await search.click()
      await page.getByRole('combobox').fill('keyboard')
      const result = page.getByRole('option', { name: /Keyboard Shortcuts/ }).first()
      await result.waitFor()
      assert.equal(await page.getByRole('option', { name: /Account & Plan/ }).count(), 0)
      await page.keyboard.press('Escape')
      await close.click()
      await page.getByText('Returned to previous conversation').waitFor()
      // Subpages must expose the same explicit return affordance.
      await page.goto(url, { waitUntil: 'domcontentloaded' })
      await search.click()
      await page.getByRole('combobox').fill('keyboard')
      if (width < 640) {
        await result.tap()
      } else {
        // Real mouse movement releases the intentional keyboard-first hover guard.
        await page.mouse.move(1, 1)
        await result.click()
      }
      await page.getByRole('heading', { name: 'Keyboard Shortcuts', exact: true }).waitFor()
      await close.click()
      await page.getByText('Returned to previous conversation').waitFor()
      cases++
      await context.close()
    }
  }
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ hasTouch: true, reducedMotion: 'reduce', viewport: { width, height: 844 } })
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`${origin}/settings-mobile-fixture.html?host=native`, { waitUntil: 'domcontentloaded' })
    const search = page.getByRole('button', { name: 'Search settings', exact: true })
    await search.waitFor()
    assert.equal(await page.getByRole('button', { name: 'Close settings', exact: true }).count(), 0)
    assert.equal(await page.locator('[data-slot="overlay-nav-toggle"]').count(), 1)
    const display = await search
      .locator('.settings-home-search-label')
      .evaluate(label => getComputedStyle(label).display)
    assert.equal(display === 'none', width < 640)
    cases++
    await page.close()
  }
  assert.deepEqual(errors, [])
  console.log(
    JSON.stringify({
      passed_cases: cases,
      themes: ['dark', 'light'],
      browser_widths: [320, 390, 428, 768, 1440],
      search_filter: true,
      close_home_and_subpage: true,
      no_floating_nav_toggle: true,
      native_preserved: true,
      page_errors: errors.length
    })
  )
} finally {
  await browser.close()
}
