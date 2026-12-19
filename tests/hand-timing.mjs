import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { preview } from 'vite'

import { measure, recordCamera } from './camera-stages.mjs'

test('local fake-camera cold and warm startup, no camera before consent', async context => {
  const server = await preview({
    mode: 'pages', base: '/midnight-memories/', build: { outDir: process.env.HAND_OUT_DIR || 'dist' },
    preview: { host: '127.0.0.1', port: 0, headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
  })
  context.after(() => server.close())
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, args: ['--use-fake-device-for-media-stream'],
  })
  context.after(() => browser.close())
  for (const cache of ['cold', 'intent']) {
    const page = await browser.newPage({
      viewport: { width: 768, height: 820 }, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block',
    })
    const url = server.resolvedUrls.local[0]
    const requests = []
    page.context().on('request', request => requests.push(new URL(request.url()).pathname))
    await page.context().grantPermissions(['camera'], { origin: new URL(url).origin })
    await page.addInitScript(measure)
    await page.addInitScript(() => {
      const audit = window.audit = { hides: 0, losses: 0, preloadErrors: 0, contexts: 0, permissionChanges: 0 }
      window.addEventListener('pagehide', () => audit.hides++)
      window.addEventListener('vite:preloadError', () => audit.preloadErrors++)
      document.addEventListener('webglcontextlost', () => audit.losses++, true)
      const get = HTMLCanvasElement.prototype.getContext
      const seen = new WeakSet()
      HTMLCanvasElement.prototype.getContext = function (...args) {
        const gl = get.apply(this, args)
        if (args[0] === 'webgl2' && gl && !seen.has(gl)) { seen.add(gl); audit.contexts++ }
        return gl
      }
      navigator.permissions.query({ name: 'camera' }).then(permission => {
        permission.onchange = () => audit.permissionChanges++
      })
    })
    if (cache === 'cold') await page.addInitScript(() => {
      const idle = window.requestIdleCallback
      window.requestIdleCallback = (run, options) => options?.timeout === 750 ? 0 : idle(run, options)
    })
    await page.goto(url)
    await page.waitForSelector('main:not([inert]) #hand')
    assert.ok(!requests.some(path => /hand-v1|hand\.worker/.test(path)))
    if (await page.locator('audio').evaluate(track => track.paused)) await page.click('[data-action=play]')
    await page.waitForFunction(() => document.querySelector('audio').currentTime > 0)
    await page.click('#hand')
    assert.equal(await page.evaluate(() => window.stages.camera), undefined)
    if (cache === 'intent') await page.waitForFunction(() =>
      performance.getEntriesByType('resource').filter(entry => entry.name.includes('/hand-v1/')).length === 4)
    assert.equal(await page.evaluate(() => window.stages.worker), undefined)
    const before = await page.locator('audio').evaluate(track => track.currentTime)
    const started = page.waitForEvent('worker')
    await page.click('#enable-hand')
    const worker = await started
    const files = await recordCamera(context, page, worker, cache)
    const audit = await page.evaluate(() => window.audit)
    const after = await page.locator('audio').evaluate(track => track.currentTime)
    const documents = requests.filter(path => path === new URL(url).pathname).length
    context.diagnostic(JSON.stringify({ cache, documents, ...audit, audioSeconds: [before, after] }))
    assert.equal(documents, 1)
    assert.ok(after > before, 'music did not advance through camera startup')
    assert.deepEqual(audit, { hides: 0, losses: 0, preloadErrors: 0, contexts: 1, permissionChanges: 0 })
    assert.ok(files.some(({ file }) => file.endsWith('.wasm')))
    assert.ok(files.some(({ file }) => file.endsWith('.task')))
    await page.click('#hand')
    await page.waitForSelector('#hand-preview', { state: 'hidden' })
    await page.close()
  }
})
