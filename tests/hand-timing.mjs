import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { preview } from 'vite'

function measure() {
  const stages = window.stages = {}
  document.addEventListener('click', event => {
    if (event.isTrusted && event.target.closest('#enable-hand')) {
      stages.click = performance.now()
      stages.inClick = true
    }
  }, true)
  document.addEventListener('click', () => { stages.inClick = false })
  const devices = navigator.mediaDevices
  const capture = devices.getUserMedia.bind(devices)
  devices.getUserMedia = async constraints => {
    stages.camera = performance.now()
    stages.synchronous = stages.inClick
    const stream = await capture(constraints)
    stages.grant = performance.now()
    return stream
  }
  const play = HTMLVideoElement.prototype.play
  HTMLVideoElement.prototype.play = function () {
    if (this.closest('#hand-preview')) {
      this.requestVideoFrameCallback(() => { stages.frame = performance.now() })
    }
    return play.call(this)
  }
  window.Worker = class extends Worker {
    constructor(url, options) {
      stages.worker = performance.now()
      super(url, options)
      this.addEventListener('message', ({ data }) => {
        if (data.type === 'ready') stages.ready = performance.now()
        if (data.type === 'result') stages.result ??= performance.now()
      })
    }
  }
}

test('local fake-camera cold and warm startup, no camera or model before consent', async context => {
  const server = await preview({
    mode: 'demo', build: { outDir: process.env.HAND_OUT_DIR || 'dist-demo' },
    preview: { host: '127.0.0.1', port: 0, headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
  })
  context.after(() => server.close())
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, args: ['--use-fake-device-for-media-stream'],
  })
  context.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 768, height: 820 }, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block',
  })
  const url = server.resolvedUrls.local[0]
  const requests = []
  page.context().on('request', request => requests.push(new URL(request.url()).pathname))
  await page.context().grantPermissions(['camera'], { origin: new URL(url).origin })
  await page.addInitScript(measure)
  for (const cache of ['cold', 'warm']) {
    requests.length = 0
    await page.goto(url)
    await page.click('main:not([inert]) #hand')
    assert.equal(await page.evaluate(() => window.stages.camera), undefined)
    assert.ok(!requests.some(path => /hand-v1|hand\.worker/.test(path)))
    const started = page.waitForEvent('worker')
    await page.click('#enable-hand')
    const worker = await started
    await page.waitForFunction(() => window.stages.result && window.stages.frame, undefined, { timeout: 95000 })
    const stages = await page.evaluate(() => window.stages)
    assert.ok(stages.synchronous && stages.camera <= stages.worker)
    const files = await worker.evaluate(() => performance.getEntriesByType('resource')
      .filter(entry => entry.name.includes('/hand-v1/'))
      .map(entry => ({
        file: new URL(entry.name).pathname.split('/').pop(), bytes: entry.transferSize, body: entry.encodedBodySize,
      })))
    assert.ok(files.some(({ file }) => file.endsWith('.wasm')))
    assert.ok(files.some(({ file }) => file.endsWith('.task')))
    const both = Math.max(stages.frame, stages.ready)
    context.diagnostic(JSON.stringify({
      cache, clickToRequestMs: stages.camera - stages.click, permissionMs: stages.grant - stages.camera,
      firstPreviewMs: stages.frame - stages.grant, workerReadyMs: stages.ready - stages.worker,
      bothToResultMs: stages.result - both, totalMs: stages.result - stages.click, files,
    }, (_, value) => typeof value === 'number' ? Math.round(value * 10) / 10 : value))
    await page.click('#hand')
    await page.waitForSelector('#hand-preview', { state: 'hidden' })
  }
})
