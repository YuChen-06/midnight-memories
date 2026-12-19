import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes, randomInt } from 'node:crypto'
import { once } from 'node:events'
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { build } from 'vite'
import { measure, recordCamera } from './camera-stages.mjs'
import { stageTrack, trackRecord } from '../deploy/primary-track.mjs'
import { inspectDemo } from '../deploy/demo.mjs'

test('local HTTPS primary Worker gates the synthetic app, direct assets, refresh and logout', { timeout: 90000 }, async context => {
  const cwd = await mkdtemp(join(tmpdir(), 'mm-primary-'))
  context.after(() => rm(cwd, { recursive: true, force: true }))
  const outDir = join(cwd, 'dist-primary')
  if (process.env.MM_PRIMARY_BUILT === '1') {
    const frozen = inspectDemo('dist-primary', 'primary')
    await cp('dist-primary', outDir, { recursive: true })
    assert.deepEqual([...inspectDemo(outDir, 'primary')], [...frozen])
  } else {
    await build({ mode: 'primary', build: { outDir }, logLevel: 'error' })
  }
  const files = inspectDemo(outDir, 'primary')
  assert.throws(() => inspectDemo(outDir, 'pages'), /Wrong experience/)
  const track = trackRecord(process.env.MM_PRIMARY_AUDIO)
  if (track) stageTrack(process.env.MM_PRIMARY_AUDIO, outDir, track)
  const config = 'wrangler.primary.jsonc'
  await cp(config, join(cwd, config))
  await cp('deploy/primary', join(cwd, 'deploy/primary'), { recursive: true })
  const bin = resolve('node_modules/.bin/wrangler')
  const options = {
    cwd, stdio: 'ignore',
    env: { HOME: cwd, PATH: process.env.PATH, WRANGLER_SEND_METRICS: 'false', CI: '1' },
  }
  execFileSync(bin, ['deploy', '--dry-run', '-c', config], { ...options, timeout: 30000 })

  const pin = '0' + String(randomInt(100_000)).padStart(5, '0')
  const secret = randomBytes(32).toString('hex')
  await writeFile(join(cwd, '.dev.vars'), `PRIMARY_PIN="${pin}"\nSESSION_SECRET="${secret}"\n`, { mode: 0o600 })
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  await new Promise(resolve => socket.close(resolve))
  const origin = 'https://127.0.0.1:' + port
  const worker = spawn(bin, ['dev', '--local', '--local-protocol', 'https', '--ip', '127.0.0.1',
    '--port', String(port), '--inspector-port', '0', '-c', config], options)
  context.after(async () => {
    if (worker.exitCode !== null) return
    const stopped = once(worker, 'exit')
    worker.kill()
    await stopped
  })
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    args: ['--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream'] })
  context.after(() => browser.close())
  const page = await browser.newPage({ ignoreHTTPSErrors: true, reducedMotion: 'reduce', viewport: { width: 320, height: 640 } })
  page.setDefaultTimeout(12000)
  await page.context().grantPermissions(['camera'], { origin })
  await page.addInitScript(() => {
    window.camera = { calls: 0, frames: 0, tracks: [] }
    const devices = navigator.mediaDevices
    const capture = devices.getUserMedia.bind(devices)
    devices.getUserMedia = async constraints => {
      window.camera.calls++
      if (constraints.audio !== false) throw new Error('Unexpected microphone request')
      const stream = await capture(constraints)
      window.camera.tracks.push(...stream.getTracks())
      return stream
    }
    window.Worker = class extends Worker {
      constructor(url, options) {
        super(url, options)
        this.addEventListener('message', ({ data }) => {
          if (data.type === 'result') window.camera.frames++
        })
      }
    }
  })
  await page.addInitScript(measure)
  const requests = []
  page.on('request', request => requests.push(new URL(request.url()).pathname))
  const handResponses = []
  page.context().on('response', response => {
    const { origin: host, pathname } = new URL(response.url())
    if (pathname.startsWith('/hand-v1/')) handResponses.push([host === origin, response.status()])
  })
  for (let retry = 0; ; retry++) {
    assert.equal(worker.exitCode, null, 'Wrangler exited early')
    try {
      const response = await page.goto(origin)
      assert.equal(response.status(), 200)
      break
    } catch (error) {
      if (retry >= 60 || !error.message.includes('ERR_CONNECTION_REFUSED')) throw error
      await delay(200)
    }
  }
  const input = page.locator('#code')
  await input.waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && !document.querySelector('canvas')))
  assert.equal(await page.locator('#digits span').count(), 6)
  const paths = [track ? '/score.mp3' : '/demo/snowfall.mp3', '/score.json', '/api/session', '/hand-v1/hand_landmarker.task', '/read.html', '/index.html',
    '/' + [...files.keys()].find(path => /^assets\/index-.*\.js$/.test(path))]
  const request = page.context().request
  for (const path of paths) {
    const locked = await request.get(origin + path)
    assert.equal(locked.status(), path === '/index.html' ? 200 : 401)
    assert.match(locked.headers()['cache-control'], /no-store/)
  }
  await page.getByRole('button', { name: '0', exact: true }).click()
  await page.keyboard.press('Backspace')
  assert.equal(await page.locator('.filled').count(), 0)
  await page.keyboard.type('1'.repeat(6))
  await page.getByRole('button', { name: '进入' }).click()
  await page.locator('output[data-error]').waitFor()
  assert.equal(await page.locator('.filled').count(), 0)
  assert.ok(await input.evaluate(node => node.value === ''))
  assert.ok(requests.every(path => path === '/' || path === '/api/unlock'))
  assert.equal(await page.evaluate(() => window.camera.calls), 0)
  await page.evaluate(value => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', value)
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData }))
  }, pin)
  assert.equal(await page.locator('.filled').count(), 6)
  await page.keyboard.press('Enter')
  await page.waitForSelector('main:not([inert]) #music')
  assert.equal(requests.filter(path => path === '/api/unlock').length, 2)
  assert.ok(!requests.some(path => path.includes('hand-v1')))
  assert.ok(await page.evaluate(() => document.cookie === '' && !!document.querySelector('meta[content="primary"]')))
  if (track) {
    const audio = page.locator('audio')
    assert.equal(await audio.getAttribute('src'), paths[0])
    if (await audio.evaluate(a => a.paused)) await page.click('[data-action=play]')
    await page.waitForFunction(() => document.querySelector('audio').currentTime > 0)
    await audio.evaluate(a => { a.currentTime = a.duration * .6 })
    await page.waitForFunction(() => {
      const a = document.querySelector('audio')
      return !a.seeking && !a.paused && a.currentTime >= a.duration * .6
    })
    const complete = await request.get(origin + paths[0])
    assert.equal(complete.status(), 200)
    const { createHash } = await import('node:crypto')
    assert.ok(createHash('sha256').update(await complete.body()).digest('hex') === track.audio)
  }
  const audio = await request.get(origin + paths[0], { headers: { Range: 'bytes=1-4' } })
  assert.equal(audio.status(), 206)
  assert.equal((await audio.body()).length, 4)
  assert.match(audio.headers()['cache-control'], /no-store/)
  assert.equal((await request.get(origin + '/assets/missing.js')).status(), 404)
  assert.equal(await page.evaluate(() => window.camera.calls), 0)
  await page.locator('#hand').click()
  assert.equal(await page.evaluate(() => window.camera.calls), 0)
  const started = page.waitForEvent('worker')
  await page.locator('#enable-hand').click()
  await page.waitForFunction(() => document.querySelector('#hand-preview video')?.videoWidth)
  await page.waitForFunction(() => window.camera.frames > 0 || document.querySelector('#hand').dataset.state === 'error',
    undefined, { timeout: 40000 })
  await recordCamera(context, page, await started, 'primary-cold')
  assert.ok(handResponses.length > 0)
  assert.deepEqual(handResponses.filter(([local, status]) => !local || status !== 200), [],
    'Worker runtime, WASM and model must load with same-origin authorization')
  assert.ok(await page.evaluate(() => window.camera.calls === 1 && window.camera.frames > 0),
    'Authorized fake camera must run the same-origin hand Worker through the gate')
  await page.locator('#hand').click()
  await page.waitForFunction(() => window.camera.tracks.length === 1 && window.camera.tracks[0].readyState === 'ended')
  await page.reload()
  await page.locator('main:not([inert]) #hand').click()
  await page.evaluate(() => new Promise(resolve => requestIdleCallback(() => resolve(), { timeout: 1000 })))
  assert.ok(!requests.slice(requests.lastIndexOf('/')).some(path => path.includes('hand-v1')))
  assert.equal(await page.evaluate(() => window.camera.calls), 0)
  const second = page.waitForEvent('worker')
  await page.click('#enable-hand')
  await recordCamera(context, page, await second, 'primary-intent')
  await page.click('#hand')
  await page.waitForFunction(() => window.camera.tracks[0]?.readyState === 'ended')
  await page.reload()
  await page.locator('main:not([inert]) #help').click()
  assert.equal(await page.evaluate(() => window.camera.calls), 0)
  await page.locator('#logout').click()
  await input.waitFor()
  assert.equal((await request.get(origin + paths[0])).status(), 401)
  const attempts = await page.evaluate(async () => {
    const statuses = []
    for (let index = 0; index < 9; index++) {
      const response = await fetch('/api/unlock', { method: 'POST', body: '1'.repeat(6) })
      statuses.push(response.status)
      if (response.status === 429) break
    }
    return statuses
  })
  assert.equal(attempts.at(-1), 429)
  assert.ok(attempts.slice(0, -1).every(status => status === 401))
  if (track) {
    for (const path of ['score.mp3', 'score.json']) await rm(join(outDir, path))
  }
  assert.deepEqual([...inspectDemo(outDir, 'primary')], [...files])
})
