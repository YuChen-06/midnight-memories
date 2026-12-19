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

function observeCamera(permission) {
  const state = window.handTest ??= {}
  Object.assign(state, { clicks: 0, calls: [], tracks: [], workers: [], results: 0, terminated: 0 })
  state.lost = state.hides = state.moves = 0
  window.addEventListener('pagehide', () => state.hides++)
  document.addEventListener('webglcontextlost', () => state.lost++, true)
  document.addEventListener('click', event => {
    if (event.isTrusted && event.target.closest('#enable-hand')) {
      state.clicks++
      state.clicking = true
    }
  }, true)
  document.addEventListener('click', () => { state.clicking = false })
  // Hold speculative work until the test explicitly grants an idle slot.
  const idle = new Map()
  let next = 0
  const requestIdle = window.requestIdleCallback.bind(window)
  const cancelIdle = window.cancelIdleCallback.bind(window)
  window.requestIdleCallback = (callback, options) => {
    if (options?.timeout !== 750) return requestIdle(callback, options)
    idle.set(--next, callback)
    return next
  }
  window.cancelIdleCallback = id => id < 0 ? idle.delete(id) : cancelIdle(id)
  state.flush = () => {
    const callbacks = [...idle.values()]
    idle.clear()
    for (const callback of callbacks) callback()
    return callbacks.length
  }
  const devices = navigator.mediaDevices
  const capture = devices.getUserMedia.bind(devices)
  devices.getUserMedia = async constraints => {
    const call = { clicks: state.clicks, video: !!constraints.video, audio: constraints.audio }
    state.synchronous = state.clicking && !state.workers.length
    state.calls.push(call)
    try {
      if (permission === 'missing') throw new DOMException('', 'NotFoundError')
      if (permission === 'busy') throw new DOMException('', 'NotReadableError')
      const stream = await capture(constraints)
      if (state.delay) await new Promise(resolve => { state.release = resolve })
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
    const server = await preview({
      mode: 'demo', build: { outDir: process.env.HAND_OUT_DIR || 'dist-demo' },
      preview: { host: '127.0.0.1', port: 0 },
    })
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
      viewport: { width: 1440, height: 900 }, deviceScaleFactor: .5, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block',
    })
    context.after(() => session.close())
    await session.grantPermissions(permission === 'denied' ? [] : ['camera'], { origin })
    const page = await session.newPage()
    let documents = 0
    page.on('request', request => { if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents++ })
    const errors = []
    const assets = new Set()
    const workers = []
    page.on('pageerror', error => errors.push(error.message))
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
    await page.addInitScript(observeCamera, permission)
    if (permission === 'replay') await page.addInitScript(observeScene)
    await page.goto(url, { waitUntil: 'networkidle' })
    assert.equal(await page.locator('#hand').count(), 1, 'Target has no #hand. Check the existing production build.')
    await page.waitForSelector('main:not([inert]) #hand')
    assert.equal(await page.evaluate(async () => (await navigator.permissions.query({ name: 'camera' })).state),
      permission === 'denied' ? 'denied' : 'granted')
    const idle = { calls: [], tracks: [], workers: 0, terminated: 0 }
    assert.deepEqual(await page.evaluate(cameraStatus), idle)
    assert.equal(await page.isVisible('#enable-hand'), false)
    assert.equal(await page.evaluate(() => window.handTest.flush()), 0)
    assert.equal(assets.size, 0)
    await page.click('#hand')
    await page.waitForSelector('#enable-hand')
    await page.evaluate(() => document.querySelector('#enable-hand').click())
    assert.deepEqual(await page.evaluate(cameraStatus), idle)
    assert.deepEqual(workers, [])
    assert.equal(assets.size, 0)
    if (permission === 'granted' && !await page.locator('meta[name=experience][content=primary]').count()) {
      await page.keyboard.press('Escape')
      assert.equal(await page.evaluate(() => window.handTest.flush()), 0)
      await page.click('#hand')
      const warmed = runtime.map(file => page.waitForResponse(directory + file))
      assert.equal(await page.evaluate(() => window.handTest.flush()), 1)
      await Promise.all((await Promise.all(warmed)).map(response => response.finished()))
      assert.deepEqual(await page.evaluate(cameraStatus), idle)
      assert.deepEqual(workers, [])
      assert.deepEqual([...assets].sort(), [...runtime].sort())
    }
    if (permission === 'replay') {
      await session.route(/\/hand\.worker[^/]*\.js$/, route => route.fulfill({
        contentType: 'text/javascript',
        body: `
          self.onmessage = ({ data }) => {
            if (data.type === 'resume') self.postMessage({ type: 'ready' })
            if (data.type === 'sample') self.sample = data.input
            if (data.type === 'frame') {
              data.image.close()
              const timestamp = data.timestamp
              const input = self.sample && { ...self.sample, timestamp }
              self.postMessage({ type: 'result', timestamp, input: input ?? null })
            }
          }
        `,
      }))
    }
    await page.evaluate(() => {
      window.handTest.canvas = document.querySelector('canvas')
      window.handTest.audio = document.querySelector('audio')
      document.querySelector('#hand-preview').addEventListener('previewmove', () => window.handTest.moves++)
    })
    await page.click('#enable-hand')
    await page.waitForFunction(() => window.handTest.calls.length > 0)
    const expected = { clicks: 1, video: true, audio: false }
    assert.equal(await page.evaluate(() => window.handTest.synchronous), true)
    assert.equal(await page.evaluate(() => window.handTest.flush()), 0)
    if (['denied', 'missing', 'busy'].includes(permission)) {
      await page.waitForSelector(stopped)
      assert.deepEqual(await page.evaluate(cameraStatus), {
        calls: [{ ...expected, error: { missing: 'NotFoundError', denied: 'NotAllowedError', busy: 'NotReadableError' }[permission] }], tracks: [], workers: 1, terminated: 1,
      })
      assert.ok(await page.isVisible('#hand-status'))
      return page
    } else {
      if (permission === 'replay') {
        await page.waitForSelector('#hand-preview[data-streaming] video')
        await page.waitForFunction(() => document.querySelector('#hand-preview video').currentTime > 0)
        assert.equal(await page.getAttribute('#hand', 'data-state'), 'starting')
        assert.match(await page.textContent('#hand-status'), /正在准备/)
        assert.equal(await page.evaluate(() => window.handTest.results), 0)
        await page.evaluate(() => window.handTest.workers[0].postMessage({ type: 'resume' }))
      }
      await page.waitForSelector(active)
      if (permission !== 'replay') await page.waitForFunction(() => window.handTest.results > 0)
      assert.deepEqual(await page.evaluate(cameraStatus), {
        calls: [expected], tracks: [['video', 'live']], workers: 1, terminated: 0,
      })
    }
    assert.equal(documents, 1)
    assert.deepEqual(await page.evaluate(() => {
      const { canvas, audio, hides, lost } = window.handTest
      return [canvas === document.querySelector('canvas'), audio === document.querySelector('audio'), hides, lost]
    }), [true, true, 0, 0])
    assert.equal(workers.length, 1)
    assert.equal(new URL(workers[0]).origin, origin)
    if (permission !== 'replay') assert.deepEqual([...assets].sort(), [...runtime].sort())
    return page
  }

  await suite.test('granted fake video runs local inference and stops with one click', async context => {
    const page = await open(context, 'granted')
    const preview = await page.locator('#hand-preview video').elementHandle()
    assert.ok(await preview.evaluate(video => video.muted && video.playsInline && video.videoWidth &&
      getComputedStyle(video).transform.startsWith('matrix(-1')))
    await page.click('#hand-preview button[aria-expanded]')
    assert.ok(await preview.evaluate(video => getComputedStyle(video).opacity === '0' && getComputedStyle(video).display !== 'none'))
    assert.match(await page.textContent('#hand-status'), /摄像头/)
    const count = await page.evaluate(() => window.handTest.results)
    await page.waitForFunction(previous => window.handTest.results >= previous + 3, count)
    await page.click('#hand-preview button[aria-expanded]')
    assert.equal(await preview.evaluate(video => getComputedStyle(video).opacity), '1')
    await page.click('#hand')
    await page.waitForSelector(stopped)
    assert.ok(await preview.evaluate(video => !video.srcObject && !video.isConnected))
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
    await page.locator('#jump').press('Enter')
    await page.click('#index button:first-child')
    await page.click('#open')
    await page.waitForSelector('#viewer[open]')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#viewer', { state: 'hidden' })
    assert.equal(await page.evaluate(() => window.handTest.calls.length), 1)
  })

  await suite.test('missing camera stops the Worker and explains the fallback', async context => {
    const page = await open(context, 'missing')
    assert.match(await page.textContent('#hand-status'), /未找到/)
  })

  await suite.test('busy camera explains how to retry', async context => {
    const page = await open(context, 'busy')
    assert.match(await page.textContent('#hand-status'), /占用/)
  })

  await suite.test('preview zoom, folded drag, restore and close share one stream', async context => {
    const page = await open(context, 'replay')
    const panel = page.locator('#hand-preview')
    const video = panel.locator('video')
    const box = await video.boundingBox()
    assert.ok(box.x > 1200 && box.y > 660, JSON.stringify(box))
    assert.ok(Math.abs(box.width * box.height / (1440 * 900) - .01) < .001)
    await page.getByRole('button', { name: '放大预览' }).click()
    assert.ok((await video.boundingBox()).width > box.width * 1.4)
    await page.getByRole('button', { name: '缩小预览' }).click()
    const fold = panel.locator('button[aria-expanded]')
    await fold.click()
    const icon = await panel.boundingBox()
    assert.ok(icon.width >= 44 && icon.width <= 52 && icon.height <= 52)
    await page.mouse.move(icon.x + icon.width / 2, icon.y + icon.height / 2)
    await page.mouse.down()
    await page.mouse.move(630, 340, { steps: 5 })
    await page.mouse.up()
    const moved = await panel.boundingBox()
    assert.ok(Math.abs(moved.x + moved.width / 2 - 630) < 2 && Math.abs(moved.y + moved.height / 2 - 340) < 2)
    assert.equal(await fold.getAttribute('aria-expanded'), 'false')
    assert.ok(await page.evaluate(() => window.handTest.moves > 0))
    await fold.press('ArrowUp')
    assert.ok(Math.abs((await panel.boundingBox()).y - moved.y + 24) < 2)
    const session = await page.context().newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 630, y: 316 }] })
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 510, y: 460 }] })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await session.detach()
    await page.waitForFunction(() => Math.abs(document.querySelector('#hand-preview').getBoundingClientRect().left - 487) < 2)
    assert.equal(await fold.getAttribute('aria-expanded'), 'false')
    await fold.tap()
    assert.equal(await fold.getAttribute('aria-expanded'), 'true')
    await page.setViewportSize({ width: 320, height: 568 })
    await page.locator('#jump').press('Enter')
    await page.click('#index button:first-child')
    await page.waitForSelector('#collection')
    for (const viewport of [{ width: 320, height: 568 }, { width: 780, height: 360 }]) {
      await page.setViewportSize(viewport)
      await page.waitForFunction(() => {
        const r = document.querySelector('#hand-preview').getBoundingClientRect()
        return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight &&
          [...document.querySelectorAll('.tools, #collection, .music-player')].every(el => {
            const b = el.getBoundingClientRect()
            return r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom
          })
      })
    }
    await panel.getByRole('button', { name: '关闭摄像头' }).click()
    await page.waitForSelector(stopped)
    assert.equal((await page.evaluate(cameraStatus)).calls.length, 1)
    assert.deepEqual((await page.evaluate(cameraStatus)).tracks, [['video', 'ended']])
  })

  await suite.test('post-boot preload error, model failure and late permission stay local', async context => {
    const page = await open(context, 'replay')
    assert.equal(await page.evaluate(() => window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }))), true)
    await page.evaluate(() => window.handTest.workers[0].onerror(new Event('error')))
    await page.waitForSelector(stopped)
    assert.deepEqual((await page.evaluate(cameraStatus)).tracks, [['video', 'ended']])
    await page.evaluate(() => { window.handTest.delay = true })
    await page.click('#hand')
    await page.click('#enable-hand')
    await page.waitForFunction(() => !!window.handTest.release)
    await page.click('#hand')
    await page.evaluate(() => window.handTest.release())
    await page.waitForFunction(() => window.handTest.tracks.length === 2 && window.handTest.tracks[1].readyState === 'ended')
    assert.equal(await page.evaluate(() => window.handTest.terminated), 2)
    assert.equal(await page.locator('#hand-preview video').count(), 0)
  })

  await suite.test('preview precedes ready; palm and pinch move only particles, never the UI or camera', async context => {
    const page = await open(context, 'replay')
    await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
      document.querySelector('#motion[aria-label="暂停动效"]').click()
    }, { once: true }))
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.waitForSelector('#motion[aria-label="继续动效"]')
    await page.waitForFunction(() => window.handTest.last && window.handTest.results >= 2)
    const baseline = await page.evaluate(() => {
      const state = window.handTest
      state.initial = state.last
      state.audit = true
      return document.querySelector('[data-action=play]').getAttribute('aria-label')
    })
    const targets = [[861, 270], [730, 170], [828, 390]]
    for (const selector of ['#help', '[data-action=play]']) {
      const box = await page.locator(selector).boundingBox()
      targets.push([box.x + box.width / 2, box.y + box.height / 2])
    }
    for (const [left, top] of targets) {
      for (const gesture of ['open-palm', 'pinch']) {
        const count = await page.evaluate(({ left, top, gesture }) => {
          const position = { x: 2 * left / innerWidth - 1, y: 1 - 2 * top / innerHeight }
          const input = { position, gesture, confidence: .95, strength: gesture === 'pinch' ? .4 : 1 }
          window.handTest.workers[0].postMessage({ type: 'sample', input })
          return window.handTest.results
        }, { left, top, gesture })
        await page.waitForFunction(previous => window.handTest.results >= previous + 3, count)
      }
    }
    await page.waitForFunction(() => window.handTest.force > .01)
    assert.equal(await page.locator('dialog[open], #collection:not([hidden]), #tip:not([hidden]), #hand-cursor').count(), 0)
    assert.equal(await page.getAttribute('[data-action=play]', 'aria-label'), baseline)
    assert.deepEqual(await page.evaluate(() => {
      const { clicksAfter, holds, plays, drift } = window.handTest
      return [clicksAfter, holds, plays, drift]
    }), [0, 0, 0, 0])
    await page.evaluate(() => window.handTest.workers[0].postMessage({ type: 'sample', input: null }))
    await page.waitForFunction(() => window.handTest.force < .001)
    await page.click('#help')
    await page.waitForSelector('#instructions[open]')
    await page.waitForSelector(stopped)
    assert.deepEqual((await page.evaluate(cameraStatus)).tracks, [['video', 'ended']])
    await page.keyboard.press('Escape')
    await page.click('#hand')
    await page.click('#enable-hand')
    await page.waitForSelector('#hand-preview[data-streaming]')
    await page.click('#hand')
    await page.waitForSelector(stopped)
    assert.deepEqual((await page.evaluate(cameraStatus)).tracks, [['video', 'ended'], ['video', 'ended']])
    assert.equal(await page.evaluate(() => window.handTest.terminated), 2)
  })
})

function observeScene() {
  const state = window.handTest
  Object.assign(state, { drift: 0, clicksAfter: 0, plays: 0, holds: 0 })
  document.addEventListener('click', () => { if (state.audit) state.clicksAfter++ }, true)
  document.addEventListener('play', () => { if (state.audit) state.plays++ }, true)
  document.addEventListener('holdstart', () => { if (state.audit) state.holds++ }, true)
  const gl = WebGL2RenderingContext.prototype
  const names = new WeakMap()
  const programs = new WeakSet()
  const get = gl.getUniformLocation
  gl.getUniformLocation = function (program, name) {
    const location = get.call(this, program, name)
    if (location && name === 'palmStrength') programs.add(program)
    if (location) names.set(location, { name, program })
    return location
  }
  const float = gl.uniform1f
  gl.uniform1f = function (location, value) {
    if (names.get(location)?.name === 'palmStrength') state.force = value
    return float.call(this, location, value)
  }
  const matrix = gl.uniformMatrix4fv
  gl.uniformMatrix4fv = function (location, transpose, value, ...rest) {
    const info = names.get(location)
    if (info?.name === 'modelViewMatrix' && programs.has(info.program)) {
      state.last = Array.from(value)
      if (state.audit) {
        for (const [index, number] of state.last.entries()) {
          const drift = Math.abs(number - state.initial[index])
          if (drift > 1e-6) state.drift = Math.max(state.drift, drift)
        }
      }
    }
    return matrix.call(this, location, transpose, value, ...rest)
  }
}
