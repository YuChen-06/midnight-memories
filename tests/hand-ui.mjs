import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { preview } from 'vite'

const active = '#hand[aria-pressed=true][data-state=active]'
const stopped = '#hand[aria-pressed=false]:not([data-state=active],[data-state=starting])'
const runtime = [
  'vision_bundle.mjs', 'wasm/vision_wasm_module_internal.js',
  'wasm/vision_wasm_module_internal.wasm', 'hand_landmarker.task',
]

function observeCamera() {
  const state = window.handTest = { clicks: 0, calls: [], tracks: [], workers: [], results: 0, terminated: 0 }
  document.addEventListener('click', event => {
    if (event.isTrusted && event.target.closest('#enable-hand')) state.clicks++
  }, true)
  const devices = navigator.mediaDevices
  const capture = devices.getUserMedia.bind(devices)
  devices.getUserMedia = async constraints => {
    const call = { clicks: state.clicks, video: !!constraints.video, audio: constraints.audio }
    state.calls.push(call)
    try {
      const stream = await capture(constraints)
      state.tracks.push(...stream.getTracks())
      return stream
    } catch (error) {
      call.error = error.name
      throw error
    }
  }
  window.Worker = class extends Worker {
    constructor(url, options) {
      super(url, options)
      state.workers.push(this)
      this.addEventListener('message', ({ data }) => {
        if (data.type === 'result') state.results++
      })
    }
    terminate() {
      state.terminated++
      super.terminate()
    }
  }
}

function cameraStatus() {
  const { calls, tracks, workers, terminated } = window.handTest
  return { calls, tracks: tracks.map(track => [track.kind, track.readyState]), workers: workers.length, terminated }
}

test('production hand control requires explicit consent', async suite => {
  let url = process.env.HAND_URL
  if (!url) {
    const server = await preview({ mode: 'demo', preview: { host: '127.0.0.1', port: 0 } })
    suite.after(() => server.close())
    url = server.resolvedUrls.local[0]
  }
  const { origin } = new URL(url)
  const directory = new URL('hand-v1/', url).href
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, args: ['--use-fake-device-for-media-stream'],
  })
  suite.after(() => browser.close())

  async function open(context, permission) {
    const session = await browser.newContext({
      viewport: { width: 1440, height: 900 }, deviceScaleFactor: .5, reducedMotion: 'reduce', serviceWorkers: 'block',
    })
    context.after(() => session.close())
    await session.grantPermissions(permission === 'denied' ? [] : ['camera'], { origin })
    const page = await session.newPage()
    const errors = []
    const assets = new Set()
    const workers = []
    page.on('pageerror', error => errors.push(error.name))
    page.on('worker', worker => workers.push(worker.url()))
    session.on('response', response => {
      if (response.url().startsWith(directory) && response.ok()) assets.add(response.url().slice(directory.length))
    })
    await session.route('**/*', route => {
      const request = route.request()
      const target = new URL(request.url())
      if (target.origin !== origin || request.method() !== 'GET') {
        errors.push(`${request.method()} ${target.origin} ${request.resourceType()}`)
        return route.abort()
      }
      if (target.pathname.includes('/hand-v1/') && !request.url().startsWith(directory)) {
        errors.push('Wrong runtime base')
        return route.abort()
      }
      return route.continue()
    })
    context.after(() => assert.deepEqual(errors, [], 'Unexpected requests or page errors'))
    await page.addInitScript(observeCamera)
    await page.goto(url, { waitUntil: 'networkidle' })
    assert.equal(await page.locator('#hand').count(), 1, 'Target has no #hand. Check the existing production build.')
    await page.waitForSelector('main:not([inert]) #hand')
    assert.equal(await page.evaluate(async () => (await navigator.permissions.query({ name: 'camera' })).state),
      permission === 'denied' ? 'denied' : 'granted')
    const idle = { calls: [], tracks: [], workers: 0, terminated: 0 }
    assert.deepEqual(await page.evaluate(cameraStatus), idle)
    assert.equal(await page.isVisible('#enable-hand'), false)
    await page.click('#hand')
    await page.waitForSelector('#enable-hand')
    await page.evaluate(() => document.querySelector('#enable-hand').click())
    assert.deepEqual(await page.evaluate(cameraStatus), idle)
    assert.deepEqual(workers, [])
    assert.equal(assets.size, 0)
    if (permission === 'replay') {
      await session.route(/\/hand\.worker[^/]*\.js$/, route => route.fulfill({
        contentType: 'text/javascript',
        body: `
          self.onmessage = ({ data }) => {
            if (data.type === 'start') self.postMessage({ type: 'ready' })
            if (data.type === 'hand-input') self.postMessage(data)
            if (data.type === 'frame') {
              data.image.close()
              self.postMessage({ type: 'result', timestamp: data.timestamp, input: null })
            }
          }
        `,
      }))
    }
    await page.click('#enable-hand')
    await page.waitForFunction(() => window.handTest.calls.length > 0)
    const expected = { clicks: 1, video: true, audio: false }
    if (permission === 'denied') {
      await page.waitForSelector(stopped)
      assert.deepEqual(await page.evaluate(cameraStatus), {
        calls: [{ ...expected, error: 'NotAllowedError' }], tracks: [], workers: 1, terminated: 1,
      })
    } else {
      await page.waitForSelector(active)
      if (permission !== 'replay') await page.waitForFunction(() => window.handTest.results > 0)
      assert.deepEqual(await page.evaluate(cameraStatus), {
        calls: [expected], tracks: [['video', 'live']], workers: 1, terminated: 0,
      })
    }
    assert.equal(workers.length, 1)
    assert.equal(new URL(workers[0]).origin, origin)
    if (permission !== 'replay') assert.deepEqual([...assets].sort(), [...runtime].sort())
    return page
  }

  await suite.test('granted fake video runs local inference and stops with one click', async context => {
    const page = await open(context, 'granted')
    await page.click('#hand')
    await page.waitForSelector(stopped)
    assert.equal(await page.isVisible('#enable-hand'), false)
    assert.deepEqual(await page.evaluate(cameraStatus), {
      calls: [{ clicks: 1, video: true, audio: false }], tracks: [['video', 'ended']], workers: 1, terminated: 1,
    })
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForSelector('main:not([inert]) #hand')
    assert.deepEqual(await page.evaluate(cameraStatus), { calls: [], tracks: [], workers: 0, terminated: 0 })
  })

  await suite.test('denied camera leaves mouse and keyboard usable', async context => {
    const page = await open(context, 'denied')
    await page.click('#memories')
    await page.click('#index button:first-child')
    await page.click('#open')
    await page.waitForSelector('#viewer[open]')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#viewer', { state: 'hidden' })
    assert.equal(await page.evaluate(() => window.handTest.calls.length), 1)
  })

  await suite.test('synthetic Worker inputs hover and pinch the visible tree targets', async context => {
    const page = await open(context, 'replay')
    for (const [left, top, name, target] of [
      [861, 270, 'The Porch Light', '#viewer[open]'],
      [730, 170, 'First Snow', '#collection'],
      [828, 390, 'Open invitation', '#letter[data-letter-state=open]'],
    ]) {
      const send = gesture => page.evaluate(({ left, top, gesture }) => {
        const position = { x: 2 * left / innerWidth - 1, y: 1 - 2 * top / innerHeight }
        const input = { position, gesture, confidence: .95, timestamp: performance.now() }
        window.handTest.workers[0].postMessage({ type: 'hand-input', input })
      }, { left, top, gesture })
      await send('none')
      await page.getByRole('tooltip', { name, exact: true }).waitFor()
      await send('pinch')
      await page.waitForSelector(target)
      if (name === 'The Porch Light') assert.equal(await page.textContent('#title'), name)
      if (name === 'First Snow') assert.equal(await page.textContent('nav [aria-pressed=true]'), name)
      await page.keyboard.press('Escape')
      await page.waitForSelector(target, { state: 'hidden' })
      await page.waitForTimeout(550)
    }
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
    await page.waitForSelector(stopped)
    assert.deepEqual((await page.evaluate(cameraStatus)).tracks, [['video', 'ended']])
  })
})
