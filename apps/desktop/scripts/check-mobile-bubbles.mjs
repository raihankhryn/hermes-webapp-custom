import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const origin = process.env.BUBBLES_FIXTURE_ORIGIN ?? 'http://127.0.0.1:5175'
const evidence = process.env.BUBBLES_EVIDENCE_DIR
const baselineCSS = process.env.BUBBLES_BASELINE_CSS ? readFileSync(process.env.BUBBLES_BASELINE_CSS, 'utf8') : null
if (evidence) mkdirSync(evidence, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true, args: ['--no-sandbox'] })
const context = await browser.newContext({ hasTouch: true, reducedMotion: 'reduce' })
let page = await context.newPage()
const errors = []
async function navigate(url) {
  const viewport = page.viewportSize()
  await page.close()
  page = await context.newPage()
  await page.setViewportSize(viewport)
  page.setDefaultTimeout(120000)
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(url, { waitUntil: 'domcontentloaded' })
}
try {
  for (const theme of ['dark', 'light']) {
    for (const width of [390, 320, 428, 844, 1440]) {
      await page.setViewportSize({ width, height: width === 844 ? 390 : 900 })
      await navigate(`${origin}/mobile-bubbles-fixture.html?shell=redesign&theme=${theme}`)
      await page.getByText('Sepertinya pesan tadi belum lengkap. Silakan kirim ulang.', { exact: true }).waitFor()
      await page.evaluate(() => document.fonts.ready)
      if (baselineCSS) {
        await page.locator('style[data-vite-dev-id*="browser-message-bubbles.css"]').evaluateAll(nodes => nodes.forEach(node => node.remove()))
        await page.addStyleTag({ content: baselineCSS })
      }
      const pin = page.locator('[data-slot=aui_user-touch-edit]').first()
      await pin.click({ trial: true })
      await page.mouse.move(0, 0)
      const g = await page.evaluate(() => {
        const rect = e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height } }
        return {
          users: [...document.querySelectorAll('.composer-human-message')].map(rect),
          contentWidths: [...document.querySelectorAll('.composer-human-message')].map(e => {
            const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
            const node = walker.nextNode()
            const range = document.createRange()
            range.selectNodeContents(node)
            const style = getComputedStyle(e)
            return range.getBoundingClientRect().width + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth)
          }),
          actions: [...document.querySelectorAll('[data-slot=aui_user-touch-pin], [data-slot=aui_user-touch-edit], [data-slot=aui_user-bubble-tail] button')].map(rect),
          assistants: [...document.querySelectorAll('[data-browser-assistant-bubble]')].map(rect),
          timeline: [...document.querySelectorAll('[data-slot=thread-timeline]')].map(rect),
          overflow: document.documentElement.scrollWidth > innerWidth
        }
      })
      assert.ok(g.users[0].width < 90, `short user prose must not inherit its action row: ${g.users[0].width}`)
      assert.ok(g.users.every((r, i) => Math.abs(r.width - g.contentWidths[i]) <= 2), `short bubbles must fit their text and padding, not their action rows: ${JSON.stringify({actual:g.users.map(r=>r.width),expected:g.contentWidths})}`)
      // The right-edge marks are intentional 8px timeline bars, not cut-off icons.
      const bars = await page.locator('[data-slot=timeline-bar]').evaluateAll(nodes => nodes.map(e => {
        const r = e.getBoundingClientRect(); return { width: r.width, right: r.right }
      }))
      assert.ok(bars.every(r => r.width === 8 && r.right < width), 'timeline marks remain completely in bounds')
      for (const selector of ['[data-slot=aui_user-touch-edit]', '[data-slot=aui_user-bubble-tail] button', '[data-slot=aui_msg-actions] button:visible']) {
        const controls = page.locator(selector)
        for (let i = 0; i < await controls.count(); i++) await controls.nth(i).click({ trial: true })
      }
      console.log(JSON.stringify({ theme, width, shortBubbleWidths: g.users.map(r => r.width), actionCount: g.actions.length, overflow: g.overflow }))
      if (evidence) await page.screenshot({ path: `${evidence}/${theme}-${width}.png` })

      assert.ok(g.actions.every(r => r.width >= 44 && r.height >= 44 && r.x >= 0 && r.right <= width), 'touch actions remain reachable 44px targets')
      assert.ok(!g.overflow, 'no document overflow')
      assert.ok(g.assistants.every(r => r.x >= 12 && r.right <= width - 12), 'assistant bubbles retain viewport margins')
    }
  }
  await page.setViewportSize({ width: 320, height: 700 })
  await navigate(`${origin}/mobile-bubbles-fixture.html?shell=redesign&rich=1`)
  await page.getByText('Formatted', { exact: true }).waitFor()
  const rich = await page.locator('[data-browser-assistant-bubble]').last().evaluate(e => {
    const r = e.getBoundingClientRect()
    const pre = e.querySelector('pre')
    return { x: r.x, right: r.right, preWidth: pre.clientWidth, codeWidth: pre.scrollWidth, preOverflow: getComputedStyle(pre).overflowX, whiteSpace: getComputedStyle(pre.querySelector('code')).whiteSpace, codeLength: pre.textContent.length, scrollers: [...pre.querySelectorAll('*')].filter(n => n.scrollWidth > n.clientWidth).map(n => ({ tag: n.tagName, slot: n.getAttribute('data-slot'), width: n.clientWidth, scroll: n.scrollWidth, overflow: getComputedStyle(n).overflowX })).slice(0, 8), overflow: document.documentElement.scrollWidth > innerWidth }
  })
  assert.ok(rich.x >= 12 && rich.right <= 308 && !rich.overflow, 'rich prose stays inside viewport')
  assert.ok(rich.codeLength >= 490 && (rich.codeWidth > rich.preWidth || rich.scrollers.some(n => n.overflow === 'auto') || ['pre-wrap', 'break-spaces'].includes(rich.whiteSpace)), `wide code is scrollable or deliberately wrapped, not discarded: ${JSON.stringify(rich)}`)
  if (evidence) await page.screenshot({ path: `${evidence}/rich-320.png` })
  await navigate(`${origin}/mobile-bubbles-fixture.html?shell=redesign&running=1`)
  await page.getByText('Synthetic streaming reply', { exact: true }).waitFor()
  const stop = page.getByRole('button', { name: 'Stop', exact: true })
  await stop.click({ trial: true })
  const stopBox = await stop.boundingBox()
  assert.ok(stopBox.width >= 44 && stopBox.height >= 44 && stopBox.x + stopBox.width <= 320, 'Stop remains a separate reachable 44px target')
  if (evidence) await page.screenshot({ path: `${evidence}/streaming-320.png` })
  await stop.click()
  await stop.waitFor({ state: 'hidden' })
  await page.locator('[data-slot=aui_user-bubble-tail] button').last().click({ trial: true })

  // Verify the mouse-only layout is byte-for-byte unaffected by the touch rule.
  const mouseContext = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } })
  const mousePage = await mouseContext.newPage()
  mousePage.setDefaultTimeout(120000)
  await mousePage.goto(`${origin}/mobile-bubbles-fixture.html?shell=redesign`, { waitUntil: 'domcontentloaded' })
  await mousePage.getByText('hi', { exact: true }).waitFor()
  const mouseBefore = await mousePage.locator('.composer-human-message').first().boundingBox()
  await mousePage.addStyleTag({ content: `@media (hover: hover) and (pointer: fine) { html[data-shell='portal'][data-hermes-desktop-host='browser'] [data-slot='aui_user-bubble-actions'] .composer-human-message { width:100%; max-width:none; margin-inline-start:0; } }` })
  const mouseAfter = await mousePage.locator('.composer-human-message').first().boundingBox()
  assert.deepEqual(mouseBefore, mouseAfter, 'desktop mouse geometry unchanged')
  if (evidence) await mousePage.screenshot({ path: `${evidence}/desktop-mouse-1440.png` })
  await mouseContext.close()
  await navigate(`${origin}/mobile-bubbles-fixture.html?shell=redesign&host=electron`)
  await page.getByText('hi', { exact: true }).waitFor()
  assert.notEqual(await page.locator('.composer-human-message').first().evaluate(e => getComputedStyle(e).borderRadius), '20px', 'native host does not adopt browser bubbles')
  assert.deepEqual(errors, [])
  console.log('PASS rich Markdown, streaming Stop, desktop mouse and native CSS isolation')
  console.log('PASS mobile bubble geometry: dark/light 320/390/428/844/1440')
} finally { await browser.close() }
