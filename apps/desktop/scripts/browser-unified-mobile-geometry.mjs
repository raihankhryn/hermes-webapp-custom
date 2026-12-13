// Isolated Chromium geometry regression. Reads source CSS; never writes the prepared workspace.
// Run from the source root: node apps/desktop/scripts/browser-unified-mobile-geometry.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const desktop = new URL('../', import.meta.url)
const require = createRequire(new URL('../../.build/webapp-workspace/apps/desktop/package.json', desktop))
const { chromium } = require('@playwright/test')
const read = path => readFileSync(new URL(path, desktop), 'utf8')
const base = [
  'src/app/redesign/tokens/space.css',
  'src/app/redesign/portal-shell.css',
  'src/app/chat/sidebar/portal/portal-sidebar.css'
]
  .map(read)
  .join('\n')
const custom = read('src/app/chat/sidebar/portal/browser-unified-sidebar.css')
const browser = await chromium.launch({ executablePath: process.env.HERMES_E2E_CHROMIUM || undefined })
let failures = 0
try {
  for (const host of ['browser', 'electron']) {
    for (const [width, height, scale] of [
      [400, 800, 1],
      [400, 800, 1.05],
      [320, 480, 1],
      [400, 600, 1.25],
      [400, 800, 2],
      [639, 800, 1],
      [640, 800, 1],
      [1024, 800, 1]
    ]) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
      // The production narrow overlay sets width inline via overlayStyle(). Utility layout
      // declarations below reproduce its fixed/full-height wrapper, not the faulty inset.
      await page.setContent(`<!doctype html><html data-shell="portal" data-hermes-desktop-host="${host}"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>
        <div data-narrow-overlay="sessions" data-narrow-overlay-side="left" style="width:var(--portal-sheet-panel-width)">
          <aside class="portal-sidebar"><div class="portal-sidebar-content"><button>Profile</button><button>New chat</button><div class="browser-project-list"><div class="portal-section-scroll">${'<p>Session fixture</p>'.repeat(60)}</div></div></div><nav class="browser-unified-nav"><button id="settings">Settings</button></nav></aside>
        </div><div data-narrow-overlay="plugin" data-narrow-overlay-side="left" style="display:none;width:var(--portal-sheet-panel-width)"></div>
        </body></html>`)
      await page.addStyleTag({
        content: `*{box-sizing:border-box}html{zoom:${scale};--browser-ui-scale:${scale};--sessions-pane-width:21.25rem;--global-nav-width:5rem;--portal-sidebar-gutter:1rem}body{margin:0}[data-narrow-overlay]{inset-block:0}.portal-sidebar{display:flex;flex-direction:column}.portal-sidebar-content{display:flex;flex:1;min-height:0;flex-direction:column}button{min-height:32px} ${base}`
      })
      const measure = () =>
        page.evaluate(() => {
          const rect = selector => {
            const r = document.querySelector(selector).getBoundingClientRect()
            return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width }
          }
          const list = document.querySelector('.portal-section-scroll')
          const settings = document.querySelector('#settings')
          const r = settings.getBoundingClientRect()
          return {
            drawer: rect('[data-narrow-overlay="sessions"]'),
            settings: rect('#settings'),
            scrollable: list.scrollHeight > list.clientHeight,
            settingsHit: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === settings
          }
        })
      const before = await measure()
      await page.addStyleTag({ content: custom })
      const after = await measure()
      try {
        if (host === 'browser' && width < 640) {
          assert.ok(
            after.drawer.left >= -1 && after.drawer.left <= 16,
            `left edge ${after.drawer.left} must be within 16px`
          )
          assert.ok(after.drawer.width > 0 && after.drawer.right <= width - 55, 'drawer leaves a dismiss scrim')
          assert.ok(
            after.settings.bottom <= height + 1 && after.settings.top >= 0 && after.settingsHit,
            'Settings remains visible and hit-testable'
          )
          assert.ok(after.scrollable, 'long session list scrolls without hiding Settings')
        } else {
          assert.deepEqual(after.drawer, before.drawer, 'native and non-compact geometry stays unchanged')
        }
        console.log(`PASS ${host} ${width}x${height} @${scale}: ${JSON.stringify(after)}`)
      } catch (error) {
        failures++
        console.error(`FAIL ${host} ${width}x${height} @${scale}: ${error.message}; geometry=${JSON.stringify(after)}`)
      }
      await page.close()
    }
  }
} finally {
  await browser.close()
}
assert.equal(failures, 0, `${failures} geometry cases failed`)
console.log('PASS all 16 geometry cases')
