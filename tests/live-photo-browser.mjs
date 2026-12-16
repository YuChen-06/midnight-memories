import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { createServer } from 'vite'

function timedMovie(clip) {
  const words = (...values) => {
    const bytes = Buffer.alloc(values.length * 4)
    values.forEach((value, index) => bytes.writeUInt32BE(value, index * 4))
    return bytes
  }
  const atom = (type, ...fields) => {
    const payload = Buffer.concat(fields)
    return Buffer.concat([words(8 + payload.length), Buffer.from(type), payload])
  }
  const moov = clip.lastIndexOf('moov') - 4
  assert.equal(moov + clip.readUInt32BE(moov), clip.length)
  const movie = Buffer.from(clip.subarray(moov + 8))
  assert.equal(movie.toString('ascii', 4, 8), 'mvhd')
  const scale = movie.readUInt32BE(20)
  movie.writeUInt32BE(4, movie.readUInt32BE(0) - 4)
  const sample = atom('mdat', words(9, 1), Buffer.of(0xff))
  const key = atom('keyd', Buffer.from('mdtacom.apple.quicktime.still-image-time'))
  const entry = atom('mebx', words(0, 1), atom('keys', atom('\0\0\0\x01', key, atom('dtyp', words(0, 65)))))
  const table = atom('stbl',
    atom('stsd', words(0, 1), entry), atom('stts', words(0, 1, 1, 1)),
    atom('stsc', words(0, 1, 1, 1, 1)), atom('stsz', words(0, 9, 1)), atom('stco', words(0, 1, moov + 8)))
  const info = atom('minf', atom('nmhd', words(0)),
    atom('dinf', atom('dref', words(0, 1), atom('url ', words(1)))), table)
  const media = atom('mdia', atom('mdhd', words(0, 0, 0, scale, 1, 0)),
    atom('hdlr', words(0, 0), Buffer.from('meta'), words(0, 0, 0), Buffer.of(0)), info)
  const header = atom('tkhd', words(3, 0, 0, 3, 0, scale + 1, 0, 0, 0, 0,
    65536, 0, 0, 0, 65536, 0, 0, 0, 1073741824, 0, 0))
  const edit = atom('edts', atom('elst', words(0, 2, scale, 0xffffffff, 65536, 1, 0, 65536)))
  return Buffer.concat([clip.subarray(0, moov), sample, atom('moov', movie, atom('trak', header, edit, media))])
}

test('Apple CDN SDK plays generated stills and MOVs silently and releases on pointer end and navigation', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'ctm-live-'))
  context.after(() => rm(directory, { force: true, recursive: true }))
  const assets = join(directory, 'assets')
  const fixtures = join(assets, 'midnight-memories')
  await mkdir(fixtures, { recursive: true })
  const clip = join(fixtures, 'sample.mov')
  const photo = join(fixtures, 'sample.jpg')
  const ffmpeg = args => execFileSync('ffmpeg', ['-loglevel', 'error', ...args])
  ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=30', '-f', 'lavfi', '-i',
    'sine=frequency=300', '-t', '3', '-c:v', 'libx264', '-c:a', 'aac', clip])
  ffmpeg(['-ss', '1', '-i', clip, '-frames:v', '1', photo])
  const plain = await readFile(clip)
  const timed = timedMovie(plain)
  const metadataClip = join(fixtures, 'timed.mov')
  await writeFile(metadataClip, timed)
  await writeFile(join(fixtures, 'invalid.mov'), 'invalid MOV')
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'd',
    '-show_entries', 'stream=codec_tag_string:packet=pts_time,size', '-of', 'json', metadataClip]))
  assert.equal(probe.streams[0].codec_tag_string, 'mebx')
  assert.deepEqual(probe.packets.map(packet => [Number(packet.pts_time), Number(packet.size)]), [[1, 9]])
  const server = await createServer({ configFile: false, envDir: false, publicDir: assets, cacheDir: join(directory, 'vite'),
    logLevel: 'silent', server: { host: '127.0.0.1', port: 0 } })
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
  const range = await fetch(base + 'timed.mov', { headers: { Range: 'bytes=0-31' } })
  assert.equal(range.status, 206)
  assert.equal(range.headers.get('content-range'), `bytes 0-31/${timed.length}`)
  assert.deepEqual(Buffer.from(await range.arrayBuffer()), timed.subarray(0, 32))
  const full = await fetch(base + 'timed.mov')
  assert.equal(full.status, 200)
  const digest = bytes => createHash('sha256').update(bytes).digest('hex')
  assert.equal(digest(Buffer.from(await full.arrayBuffer())), digest(timed))
  context.diagnostic(`Synthetic SHA-256: JPEG ${digest(await readFile(photo))}, MOV ${digest(plain)}, timed MOV ${digest(timed)}`)
  const requests = []
  const cdn = 'https://cdn.apple-livephotoskit.com/lpk/1/livephotoskit.js'
  let sdk = 'corrupt'
  await page.route('**/*', route => {
    const url = route.request().url()
    requests.push(url)
    if (url === cdn) {
      assert.equal(route.request().headers().referer, undefined)
      if (sdk === 'offline') return route.abort()
      return sdk === 'corrupt' ? route.fulfill({ body: 'parent.modifiedSdk = true', contentType: 'application/javascript',
        headers: { 'access-control-allow-origin': '*' } }) : route.continue()
    }
    if (url === base) return route.fulfill({ contentType: 'text/html',
      body: '<img id="still" src="./sample.jpg" style="position:absolute"><div id="live" style="position:relative;width:320px;height:240px"></div>' })
    return url.startsWith(origin) ? route.continue() : route.abort()
  })
  await page.goto(base)
  await page.evaluate(async () => {
    const { mountLivePhoto } = await import('/src/features/live-photo/LivePhotoPlayer.ts')
    const host = document.querySelector('#live')
    window.mountPhoto = (photoTime, videoSrc = './sample.mov') => {
      window.disposePhoto?.()
      window.disposePhoto = mountLivePhoto(host, {
        type: 'live-photo', photoSrc: './sample.jpg', videoSrc, photoTime,
      })
    }
    window.mountPhoto(1)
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
  const still = page.locator('#still')
  assert.equal(await still.evaluate(image => image.naturalWidth), 320)
  const initial = await still.screenshot()
  async function press() {
    await page.mouse.move(160, 120)
    await page.mouse.down()
  }
  const badge = page.locator('#live button')
  const playing = page.frameLocator('#live iframe').locator('[data-is-playing=true]')
  await press()
  await page.getByText('Motion unavailable').waitFor()
  await page.mouse.up()
  assert.equal(await page.evaluate(() => window.modifiedSdk), undefined)
  assert.ok(!requests.includes(base + 'sample.mov'))
  assert.deepEqual(await page.evaluate(() => window.playbackEvents), ['error'])
  sdk = 'offline'
  await page.evaluate(() => window.mountPhoto(1))
  await badge.click()
  await page.getByText('Motion unavailable').waitFor()
  assert.ok(!requests.includes(base + 'sample.mov'))
  sdk = 'online'
  await page.evaluate(() => {
    window.playbackEvents = []
    window.mountPhoto(1)
  })
  await press()
  await page.mouse.up()
  assert.equal(await page.locator('#live iframe').count(), 0)
  assert.ok(!requests.includes(base + 'sample.mov'))
  await press()
  await playing.waitFor()
  assert.deepEqual(await page.evaluate(() => {
    const frame = document.querySelector('#live iframe')
    const player = frame.contentDocument.querySelector('[data-is-playing=true]')
    window.activeVideo = player.video
    window.player = player
    window.firstFrame = player.renderedTime
    return [frame.contentWindow.LivePhotosKit.VERSION, player.photoTime, player.playbackStyle, player.video.muted,
      player.video.duration, player.video.playsInline]
  }), ['1.5.8', 1, 'full', true, 3, true])
  await page.waitForFunction(() => window.player.renderedTime > window.firstFrame + 0.1)
  await page.locator('#live').evaluate(host => { host.style.width = '210px' })
  await page.waitForFunction(() => document.querySelector('#live iframe')?.contentWindow.innerWidth === 210)
  await page.mouse.up()
  assert.deepEqual(await page.evaluate(() => [window.activeVideo.paused, window.activeVideo.getAttribute('src'),
    document.querySelectorAll('#live iframe').length]), [true, null, 0])
  await badge.click()
  await playing.waitFor()
  await page.waitForFunction(() => window.playbackEvents.includes('ended'))
  const events = await page.evaluate(() => window.playbackEvents)
  for (const event of ['photoload', 'videoload', 'canplay']) assert.ok(events.includes(event))
  assert.ok(!events.includes('error'))
  assert.equal(await page.locator('#live iframe').count(), 0)
  assert.ok(await still.isVisible())
  assert.equal(digest(await still.screenshot()), digest(initial))
  const session = await page.context().newCDPSession(page)
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 122, y: 80 }] })
  await playing.waitFor()
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForSelector('#live iframe', { state: 'detached' })
  await press()
  await playing.waitFor()
  await page.evaluate(() => window.disposePhoto())
  await page.mouse.up()
  assert.equal(await page.locator('#live > *').count(), 0)
  await page.evaluate(() => window.mountPhoto(undefined, './timed.mov'))
  await badge.click()
  await playing.waitFor()
  assert.equal(await playing.evaluate(player => player.photoTime), 1)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    delete document.hidden
  })
  assert.equal(await page.locator('#live iframe').count(), 0)
  await page.evaluate(() => {
    window.mountPhoto(1)
    document.querySelector('#live button').click()
    window.mountPhoto(0)
  })
  assert.equal(await page.locator('#live iframe').count(), 0)
  await badge.click()
  await playing.waitFor()
  assert.equal(await playing.evaluate(player => player.photoTime), 0)
  await badge.click()
  assert.equal(await page.locator('#live iframe').count(), 0)
  for (const args of [[], [3], [4], [1, './invalid.mov']]) {
    await page.evaluate(args => window.mountPhoto(...args), args)
    await badge.click()
    await page.getByText('Motion unavailable').waitFor()
    assert.equal(await page.locator('#live iframe').count(), 0)
    assert.ok(await still.isVisible())
  }
  const before = requests.length
  for (const invalid of [null, -1, NaN, Infinity]) {
    await page.evaluate(time => window.mountPhoto(time), invalid)
    await badge.click()
    await page.getByText('Motion unavailable').waitFor()
  }
  assert.equal(requests.length, before)
  assert.ok(requests.every(url => url.startsWith(origin) || url === cdn))
  assert.deepEqual(errors, [])
})
