import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('Pages production build in Chromium', async context => {
  const outDir = await mkdtemp(join(tmpdir(), 'tree-pages-'))
  const config = { mode: 'pages', build: { outDir }, logLevel: 'error' }
  context.after(() => rm(outDir, { recursive: true, force: true }))
  await build(config)
  const server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } })
  context.after(() => server.close())
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH })
  context.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: .5 })
  const url = server.resolvedUrls.local[0]
  const errors = []
  const requests = new Set()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.url())
    requests.add(response.url())
  })
  const button = name => page.getByRole('button', { name, exact: true })
  const viewer = page.locator('#viewer')
  const skip = page.locator('#skip')
  const active = page.locator('nav [aria-pressed=true]')
  const ready = () => page.locator('main:not(.arriving) nav button').first().waitFor()
  const frame = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

  await context.test('intro finishes naturally and can be skipped', async () => {
    await page.goto(url)
    await skip.waitFor()
    await ready()
    assert.equal(await skip.isVisible(), false)
    assert.equal(await page.locator('#fallback').isVisible(), false)
    assert.equal(await page.locator('canvas').count(), 1)
    assert.equal(await page.title(), 'Christmas Tree Memory — A Little Christmas World')
    assert.equal([...requests].filter(path => path.endsWith('-sm.webp')).length, 10)
    assert.ok(requests.has(url + 'star.svg') && requests.has(url + 'midnight.webp'))
    await page.reload()
    await skip.click()
    await ready()
    assert.equal(await skip.isVisible(), false)
  })

  await context.test('rapid switching, toggle, dialog during opening and focus', async () => {
    await button('First Snow').click()
    await button('First Snow').click()
    assert.equal(await active.count(), 0)
    await page.locator('nav button').evaluateAll(buttons => {
      for (const index of [1, 2, 1, 1, 4, 0]) buttons[index].click()
    })
    assert.equal(await active.textContent(), 'First Snow')
    await button('Open photo').click()
    assert.equal(await page.locator('#title').textContent(), 'The Porch Light')
    await page.keyboard.press('Escape')
    await viewer.waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => document.activeElement.id), 'open')
    assert.equal(await active.textContent(), 'First Snow')
    await button('Back to tree').click()
    assert.equal(await active.count(), 0)
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'First Snow')
  })

  await context.test('letter loads on demand, skips and closes during an interrupted reveal', async () => {
    assert.ok(![...requests].some(path => /Letter-|MusicPlayer-|SoftAccessGate-|\.mp3/.test(path)))
    const invitation = page.locator('#invitation')
    await invitation.evaluate(button => { button.click(); button.click() })
    await page.click('#skip-letter')
    await page.waitForSelector('#letter[data-letter-state=open]')
    assert.equal(await page.locator('#letter-title').innerText(), 'A small invitation')
    await page.keyboard.press('Escape')
    await page.locator('#letter').waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => document.activeElement.id), 'invitation')
    await invitation.click()
    await button('Close invitation').click()
    await page.locator('#letter').waitFor({ state: 'hidden' })
    assert.equal(await page.locator('.letter-stage').count(), 0)
  })

  await context.test('music requests a single track only on Play and responds to controls', async () => {
    await button('Open music player').click()
    const audio = page.locator('audio')
    await button('Play track').waitFor()
    assert.equal(await audio.getAttribute('preload'), 'none')
    assert.equal(await audio.getAttribute('src'), null)
    assert.ok(![...requests].some(path => path.endsWith('.mp3')))
    await button('Play track').click()
    await page.waitForFunction(() => document.querySelector('audio').currentTime > 0)
    assert.ok(requests.has(url + 'demo/snowfall.mp3'))
    await button('Mute track').click()
    await button('Loop track').click()
    assert.ok(await audio.evaluate(track => track.muted && !track.loop))
    await page.getByLabel('Volume').press('End')
    await button('Pause track').click()
    assert.ok(await audio.evaluate(track => track.volume === 1 && !track.muted && track.paused))
  })

  await context.test('reduced motion, ribbon picking, on-demand loading and drag threshold', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    requests.clear()
    await page.reload({ waitUntil: 'networkidle' })
    await ready()
    assert.equal(await skip.isVisible(), false)
    const photos = () => [...requests].filter(path => path.includes('/demo/'))
    assert.equal(photos().length, 10)
    assert.ok(photos().every(path => path.endsWith('-sm.webp')))
    await frame()
    await page.mouse.click(730, 170)
    assert.equal(await active.textContent(), 'First Snow')
    await page.waitForFunction(() => performance.getEntriesByType('resource')
      .filter(entry => entry.name.endsWith('-sm.webp')).length === 18)
    assert.ok(photos().every(path => path.endsWith('-sm.webp')))
    await frame()
    await page.mouse.click(121, 474)
    await viewer.waitFor()
    await page.locator('#photo').evaluate(image => image.decode())
    assert.ok(requests.has(url + 'demo/01.webp'))
    await page.keyboard.press('ArrowLeft')
    assert.equal(await page.locator('#count').textContent(), '10 / 10')
    await button('Next memory').click()
    assert.equal(await page.locator('#count').textContent(), '1 / 10')
    await button('Close memory').click()
    await page.keyboard.press('Escape')
    assert.equal(await active.count(), 0)
    await frame()
    await page.mouse.click(861, 270)
    await viewer.waitFor()
    await page.keyboard.press('Escape')
    await page.mouse.move(861, 270)
    await page.mouse.down()
    await page.mouse.move(640, 340)
    await page.mouse.move(861, 270)
    await page.mouse.up()
    assert.equal(await viewer.isVisible(), false)
    assert.ok([...requests].every(path => path.startsWith(url)))
  })

  await context.test('envelope picking and restoring a manually orbited and zoomed camera', async () => {
    await page.reload({ waitUntil: 'networkidle' })
    await ready()
    await frame()
    await page.mouse.click(828, 390)
    await page.waitForSelector('#letter[data-letter-state=open]')
    assert.equal(await page.isVisible('#skip-letter'), false)
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(() => document.activeElement.localName), 'canvas')
    const view = async () => {
      await frame()
      return page.screenshot({ clip: { x: 350, y: 120, width: 740, height: 550 } })
    }
    const initial = await view()
    await page.mouse.move(300, 400)
    await page.mouse.down()
    await page.mouse.move(480, 430)
    await page.mouse.up()
    await page.mouse.wheel(0, -320)
    await page.mouse.move(60, 120)
    const adjusted = await view()
    assert.ok(!initial.equals(adjusted))
    await button('Open invitation').click()
    await page.waitForSelector('#letter[data-letter-state=open]')
    await page.keyboard.press('Escape')
    assert.ok(adjusted.equals(await view()), 'Camera must return to the same framing')
  })

  await context.test('a preload failure reloads only once per entry', async () => {
    const preload = () => page.evaluate(() => window.dispatchEvent(new Event('vite:preloadError', { cancelable: true })))
    await Promise.all([page.waitForEvent('domcontentloaded'), preload()])
    await ready()
    assert.equal(await preload(), true)
  })
  assert.deepEqual(errors, [])
})

test('synthetic personal build defers the scene, handles CORS and falls back to stills', async context => {
  const outDir = await mkdtemp(join(tmpdir(), 'tree-sample-'))
  context.after(() => rm(outDir, { recursive: true, force: true }))
  const config = { mode: 'sample', build: { outDir }, logLevel: 'error' }
  await build({ ...config, plugins: [{
    name: 'test-media',
    load(id) {
      if (id.endsWith('/private.example/manifest.ts')) {
        return `import thumbnail from './lake-small.webp'
          import image from './lake.webp'
          const live = { id: 'lake', title: 'Lake', date: '2026-10-10', groupId: 'winter', note: '',
            thumbnail, image, featured: true, type: 'live-photo', medium: '/medium.webp',
            photoSrc: 'https://media.invalid/still.webp', videoSrc: '/motion.mov' }
          export default { groups: [{ id: 'winter', title: 'Winter', icon: 'snow' }],
            memories: [live, { ...live, id: 'blocked', featured: false, medium: '/broken.webp' }] }`
      }
    },
    enforce: 'pre',
  }] })
  const server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } })
  context.after(() => server.close())
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH })
  context.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce', deviceScaleFactor: .5 })
  const requests = []
  const errors = []
  page.on('request', request => requests.push(request.url()))
  page.on('pageerror', error => errors.push(error.message))
  const url = server.resolvedUrls.local[0]
  const fixture = { path: 'private.example/lake-small.webp', contentType: 'image/webp' }
  await page.route('**/medium.webp', route => route.fulfill(fixture))
  await page.route('**/broken.webp', route => route.fulfill({ status: 404 }))
  await page.route('https://media.invalid/**', route => route.fulfill({
    ...fixture, headers: { 'Access-Control-Allow-Origin': 'https://other.invalid' },
  }))
  await page.route('**/motion.mov', route => route.fulfill({ status: 404 }))
  await page.goto(url, { waitUntil: 'networkidle' })
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/)
  assert.match(await (await page.request.get(url + 'robots.txt')).text(), /Disallow: \//)
  await page.keyboard.type('32')
  await page.keyboard.press('Backspace')
  assert.equal(await page.locator('[data-filled=true]').count(), 1)
  await page.click('#gate-reset')
  await page.keyboard.type('000000')
  assert.match(await page.innerText('#gate-status'), /Incorrect/)
  assert.ok(!requests.some(path => /three-|manifest-|launch-|versioned\/|LivePhotoPlayer/.test(path)))
  await page.keyboard.type('12345')
  await page.click('[data-key="6"]')
  await page.click('nav button')
  assert.equal(await page.isVisible('#music'), false)
  await page.click('#open')
  const decode = () => page.locator('#photo').evaluate(image => image.decode())
  await decode()
  assert.equal(await page.getAttribute('#photo', 'src'), '/medium.webp')
  assert.equal(requests.filter(path => path.includes('/versioned/')).length, 1)
  await page.click('#full')
  await decode()
  assert.equal(requests.filter(path => path.includes('/versioned/')).length, 2)
  assert.ok(!requests.some(path => path.endsWith('.mov')))
  await page.click('#live button')
  await page.getByText('Motion unavailable').waitFor()
  assert.ok(await page.isVisible('#photo'))
  const previous = await page.locator('video').elementHandle()
  await page.click('#next')
  assert.ok(await previous.evaluate(video => !video.isConnected && !video.hasAttribute('src')))
  await page.waitForFunction(() => document.querySelector('#photo').src.includes('/versioned/'))
  await decode()
  assert.ok(requests.includes('https://media.invalid/still.webp'))
  assert.deepEqual(errors, [])
})
