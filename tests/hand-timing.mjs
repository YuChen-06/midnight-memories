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
    if (cache === 'cold') await page.addInitScript(() => {
      const idle = window.requestIdleCallback
      window.requestIdleCallback = (run, options) => options?.timeout === 750 ? 0 : idle(run, options)
    })
    await page.goto(url)
    await page.waitForSelector('main:not([inert]) #hand')
    assert.ok(!requests.some(path => /hand-v1|hand\.worker/.test(path)))
    await page.click('#hand')
    assert.equal(await page.evaluate(() => window.stages.camera), undefined)
    if (cache === 'intent') await page.waitForFunction(() =>
      performance.getEntriesByType('resource').filter(entry => entry.name.includes('/hand-v1/')).length === 4)
    assert.equal(await page.evaluate(() => window.stages.worker), undefined)
    const started = page.waitForEvent('worker')
    await page.click('#enable-hand')
    const worker = await started
    const files = await recordCamera(context, page, worker, cache)
    assert.ok(files.some(({ file }) => file.endsWith('.wasm')))
    assert.ok(files.some(({ file }) => file.endsWith('.task')))
    await page.click('#hand')
    await page.waitForSelector('#hand-preview', { state: 'hidden' })
    await page.close()
  }
})
