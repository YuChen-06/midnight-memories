import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { createServer } from 'vite'

test('Apple CDN SDK plays a generated pair silently and releases on hold end and navigation', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'ctm-live-'))
  context.after(() => rm(directory, { force: true, recursive: true }))
  const clip = join(directory, 'sample.mov')
  const photo = join(directory, 'sample.jpg')
  const ffmpeg = args => execFileSync('ffmpeg', ['-loglevel', 'error', ...args])
  ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=30', '-f', 'lavfi', '-i',
    'sine=frequency=300', '-t', '3', '-c:v', 'libx264', '-c:a', 'aac', '-movflags', '+faststart', clip])
  ffmpeg(['-ss', '1', '-i', clip, '-frames:v', '1', photo])
  const server = await createServer({ mode: 'demo', logLevel: 'silent', server: { host: '127.0.0.1', port: 0 } })
  context.after(() => server.close())
  await server.listen()
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH })
  context.after(() => browser.close())
  const page = await browser.newPage({ hasTouch: true })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const origin = server.resolvedUrls.local[0]
  const base = origin + 'midnight-memories/'
  const requests = []
  const cdn = 'https://cdn.apple-livephotoskit.com/lpk/1/livephotoskit.js'
  let corrupt = true
  await page.route('**/*', route => {
    const url = route.request().url()
    requests.push(url)
    if (url === cdn) {
      assert.equal(route.request().headers().referer, undefined)
      return corrupt ? route.fulfill({ body: 'window.modifiedSdk = true', contentType: 'application/javascript',
        headers: { 'access-control-allow-origin': '*' } }) : route.continue()
    }
    if (url === base) return route.fulfill({ contentType: 'text/html',
      body: '<div id="live" style="position:relative;width:320px;height:240px"></div>' })
    if (url === base + 'sample.jpg') return route.fulfill({ path: photo, contentType: 'image/jpeg' })
    if (url === base + 'sample.mov') return route.fulfill({ path: clip, contentType: 'video/quicktime' })
    return url.startsWith(origin) ? route.continue() : route.abort()
  })
  await page.goto(base)
  await page.evaluate(async () => {
    const { mountLivePhoto } = await import('/src/features/live-photo/LivePhotoPlayer.ts')
    const host = document.querySelector('#live')
    window.mountPhoto = photoTime => mountLivePhoto(host, {
      type: 'live-photo', photoSrc: './sample.jpg', videoSrc: './sample.mov', photoTime,
    })
    window.disposePhoto = window.mountPhoto(1)
    window.playbackEvents = []
    new MutationObserver(() => {
      const root = host.querySelector('iframe')?.contentDocument
      if (!root || root.tracked) return
      root.tracked = true
      for (const event of ['photoload', 'videoload', 'canplay', 'ended', 'error']) {
        root.addEventListener(event, () => window.playbackEvents.push(event), true)
      }
    }).observe(host, { subtree: true, childList: true })
  })
  assert.ok(!requests.includes(cdn) && !requests.includes(base + 'sample.mov'))
  const hold = event => page.dispatchEvent('#live', event)
  const playing = page.frameLocator('#live iframe').locator('[data-is-playing=true]')
  await hold('holdstart')
  await page.getByText('Motion unavailable').waitFor()
  assert.equal(await page.evaluate(() => window.modifiedSdk), undefined)
  assert.ok(!requests.includes(base + 'sample.mov'))
  corrupt = false
  assert.deepEqual(await page.evaluate(() => window.playbackEvents), ['error'])
  await page.evaluate(() => {
    window.playbackEvents = []
    window.disposePhoto()
    window.disposePhoto = window.mountPhoto(1)
    for (const event of ['holdstart', 'holdend']) document.querySelector('#live').dispatchEvent(new Event(event))
  })
  assert.equal(await page.locator('#live iframe').count(), 0)
  assert.ok(!requests.includes(base + 'sample.mov'))
  await hold('holdstart')
  await playing.waitFor()
  assert.deepEqual(await page.evaluate(() => {
    const frame = document.querySelector('#live iframe')
    const player = frame.contentDocument.querySelector('[data-is-playing=true]')
    window.activeVideo = player.video
    return [frame.contentWindow.LivePhotosKit.VERSION, player.photoTime, player.playbackStyle, player.video.muted]
  }), ['1.5.8', 1, 'full', true])
  await page.locator('#live').evaluate(host => { host.style.width = '210px' })
  await page.waitForFunction(() => document.querySelector('#live iframe')?.contentWindow.innerWidth === 210)
  await hold('holdend')
  assert.deepEqual(await page.evaluate(() => [window.activeVideo.paused, window.activeVideo.getAttribute('src'),
    document.querySelectorAll('#live iframe').length]), [true, null, 0])
  await page.getByRole('button', { name: /LIVE/ }).click()
  await playing.waitFor()
  await page.waitForFunction(() => window.playbackEvents.includes('ended'))
  const events = await page.evaluate(() => window.playbackEvents)
  for (const event of ['photoload', 'videoload', 'canplay']) assert.ok(events.includes(event))
  assert.ok(!events.includes('error'))
  const session = await page.context().newCDPSession(page)
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 122, y: 80 }] })
  await playing.waitFor()
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForSelector('#live iframe', { state: 'detached' })
  await hold('holdstart')
  await playing.waitFor()
  await page.evaluate(() => window.disposePhoto())
  assert.equal(await page.locator('#live > *').count(), 0)
  await page.evaluate(() => { window.disposePhoto = window.mountPhoto() })
  await hold('holdstart')
  await page.getByText('Motion unavailable').waitFor()
  assert.equal(await page.locator('#live iframe').count(), 0)
  assert.ok(requests.every(url => url.startsWith(origin) || url === cdn))
  assert.deepEqual(errors, [])
})
