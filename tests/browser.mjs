import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('Pages production build in Chromium', async context => {
  const existing = process.env.MM_PAGES_BUILT === '1'
  const outDir = existing ? 'dist' : await mkdtemp(join(tmpdir(), 'tree-pages-'))
  const config = { mode: 'pages', build: { outDir }, logLevel: 'error' }
  if (!existing) {
    context.after(() => rm(outDir, { recursive: true, force: true }))
    await build(config)
  }
  const local = { host: '127.0.0.1', port: 0 }
  const server = await preview({ ...config, base: '/midnight-memories/', preview: local })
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
  const index = page.locator('#jump')
  const choose = async name => {
    await index.press('Enter')
    await button(name).click()
  }
  const active = page.locator('nav [aria-pressed=true]')
  const ready = () => page.locator('main:not(.arriving):not([inert])[data-scene-state]').waitFor({ state: 'attached' })
  const frame = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

  await context.test('the same artifact loads at the root and on Pages', async () => {
    assert.equal(new URL(url).pathname, '/midnight-memories/')
    const root = await preview({ ...config, base: '/', preview: local })
    const home = root.resolvedUrls.local[0]
    const tab = await browser.newPage({ reducedMotion: 'reduce', deviceScaleFactor: .5 })
    try {
      const failures = []
      tab.on('response', response => { if (!response.ok()) failures.push(response.url()) })
      await tab.goto(home, { waitUntil: 'networkidle' })
      await tab.keyboard.press('Tab')
      assert.equal(await tab.evaluate(() => document.activeElement.id), 'jump')
      await tab.keyboard.press('Enter')
      await tab.click('#invitation')
      await tab.waitForSelector('#letter[data-letter-state=open]')
      await tab.evaluate(() => document.fonts.ready)
      assert.deepEqual(failures, [])
      assert.equal(await (await tab.request.get(home)).text(), await (await tab.request.get(url)).text())
    } finally {
      await tab.close()
      await root.close()
    }
  })

  await context.test('a long frame does not extend the intro lock', async () => {
    const tab = await browser.newPage({ deviceScaleFactor: .5 })
    try {
      await tab.clock.install()
      await tab.goto(url)
      await tab.waitForSelector('main.arriving canvas[style*="opacity"]')
      await tab.clock.fastForward(6000)
      assert.equal(await tab.locator('main').evaluate(main => main.inert), false)
    } finally {
      await tab.close()
    }
  })

  await context.test('intro ignores pointer, wheel and keyboard until it finishes', async () => {
    await page.goto(url)
    await page.waitForSelector('main.arriving[inert] canvas')
    await page.mouse.click(730, 170)
    await page.mouse.wheel(0, -320)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Tab')
    assert.ok(await page.locator('main').evaluate(main => main.inert && !main.contains(document.activeElement)))
    await ready()
    assert.equal(await page.locator('nav').isVisible(), false)
    assert.equal(await active.count(), 0)
    assert.equal(await page.locator('#fallback').isVisible(), false)
    assert.equal(await page.locator('canvas').count(), 1)
    assert.equal(await page.title(), 'Merry Christmas')
    assert.equal(await page.textContent('.brand h1'), 'Merry Christmas')
    assert.equal(await page.locator('.brand p').count(), 0)
    assert.equal(await viewer.evaluate(n => getComputedStyle(n, '::backdrop').backdropFilter), 'none')
    assert.equal([...requests].filter(path => path.endsWith('-sm.webp')).length, 10)
    assert.ok(requests.has(url + 'star.svg') && requests.has(url + 'midnight.webp'))
    await page.mouse.move(730, 170)
    await page.getByRole('tooltip', { name: 'First Snow' }).waitFor()
    await page.mouse.click(730, 170)
    assert.equal(await active.textContent(), 'First Snow')
    await page.keyboard.press('Escape')
  })

  await context.test('rapid switching, toggle, dialog during opening and focus', async () => {
    await choose('First Snow')
    await choose('First Snow')
    assert.equal(await active.count(), 0)
    await page.locator('nav button').evaluateAll(buttons => {
      for (const index of [1, 2, 1, 1, 4, 0]) buttons[index].click()
    })
    assert.equal(await active.textContent(), 'First Snow')
    await index.press('Enter')
    await page.keyboard.press('Escape')
    await page.locator('#index').waitFor({ state: 'hidden' })
    assert.equal(await active.textContent(), 'First Snow')
    await button('打开相片').click()
    assert.equal(await page.locator('#title').textContent(), 'The Porch Light')
    await page.keyboard.press('Escape')
    await viewer.waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => document.activeElement.id), 'open')
    assert.equal(await active.textContent(), 'First Snow')
    await button('回到树前').click()
    assert.equal(await active.count(), 0)
    assert.equal(await page.evaluate(() => document.activeElement.localName), 'canvas')
  })

  await context.test('viewer uses a staged image and notes transition', async () => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.reload()
    await ready()
    await choose('First Snow')
    await button('打开相片').click()
    await viewer.waitFor()
    assert.equal(await viewer.getAttribute('data-viewer-state'), 'opening')
    assert.equal(await page.locator('#viewer-copy').getAttribute('data-entered'), null)
    await page.waitForFunction(() => document.querySelector('#viewer')?.getAttribute('data-viewer-state') === 'open')
    assert.equal(await page.locator('#viewer-copy').getAttribute('data-entered'), 'true')
    assert.notEqual(await page.locator('.print').evaluate(print => print.style.transform), '')
    await button('下一张').click()
    await page.waitForFunction(() => document.querySelector('#viewer-copy')?.getAttribute('data-entered') === 'true')
    await button('关闭相片').click()
    await viewer.waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => document.activeElement.id), 'open')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await button('继续动效').waitFor()
    await button('回到树前').click()
    await frame()
    await page.mouse.move(861, 270)
    await page.getByRole('tooltip', { name: 'The Porch Light' }).waitFor()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await button('暂停动效').waitFor()
    await page.evaluate(() => {
      document.addEventListener('pointerup', () => {
        const bounds = document.querySelector('.print').getBoundingClientRect()
        window.firstPrint = [bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, bounds.width]
      }, { once: true })
    })
    await page.mouse.click(861, 270)
    const initial = await page.evaluate(() => window.firstPrint)
    assert.ok(Math.abs(initial[0] - 861) < 65 && Math.abs(initial[1] - 270) < 65 && initial[2] < 140, initial.join(', '))
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowLeft')
    await page.waitForSelector('#viewer[data-viewer-state=open]')
    try {
      await page.setViewportSize({ width: 1280, height: 820 })
      await page.keyboard.press('Escape')
      await page.keyboard.press('ArrowRight')
      await viewer.waitFor({ state: 'hidden' })
    } finally {
      await page.setViewportSize({ width: 1440, height: 900 })
    }
    assert.equal(await page.evaluate(() => document.activeElement.localName), 'canvas')
  })

  await context.test('letter loads on demand, skips and closes during an interrupted reveal', async () => {
    assert.ok(![...requests].some(path => /Letter-|SoftAccessGate-|hand\.worker-|\.task|\.wasm/.test(path)))
    const invitation = page.locator('#invitation')
    await index.press('Enter')
    await invitation.evaluate(button => { button.click(); button.click() })
    await page.click('#skip-letter')
    await page.waitForSelector('#letter[data-letter-state=open]')
    await page.evaluate(() => document.fonts.ready)
    assert.ok([...requests].some(path => /caveat-latin-.*\.woff2$/.test(path)))
    assert.equal(await page.locator('#letter-title').innerText(), 'A small invitation')
    await page.keyboard.press('Escape')
    await page.locator('#letter').waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => document.activeElement.id), 'jump')
    await choose('拆开这封信')
    await button('关闭邀请信').click()
    await page.locator('#letter').waitFor({ state: 'hidden' })
    assert.equal(await page.locator('.letter-stage').count(), 0)
  })

  await context.test('music attempts one track on entry and responds to controls', async () => {
    const audio = page.locator('audio')
    assert.equal(await audio.count(), 1)
    assert.equal(await audio.getAttribute('preload'), 'none')
    assert.match(await audio.getAttribute('src'), /demo\/snowfall\.mp3$/)
    if (await audio.evaluate(track => track.paused)) await button('播放音乐').click()
    await button('展开播放器').click()
    await page.waitForFunction(() => document.querySelector('audio').currentTime > 0)
    assert.ok(requests.has(url + 'demo/snowfall.mp3'))
    await button('静音').click()
    await button('单曲循环').click()
    assert.ok(await audio.evaluate(track => track.muted && !track.loop))
    await page.getByLabel('音量').press('End')
    await button('暂停音乐').click()
    assert.ok(await audio.evaluate(track => track.volume === 1 && !track.muted && track.paused))
    await page.getByLabel('播放进度').press('Home')
    await page.getByLabel('播放进度').press('ArrowRight')
    assert.ok(await audio.evaluate(track => Math.abs(track.currentTime - .1) < .01))
    await button('收起播放器').click()
    assert.ok(await page.locator('#music-controls').evaluate(node => node.inert))
    await page.locator('#music-controls').waitFor({ state: 'hidden' })
    assert.equal(await page.isVisible('#music-controls'), false)
    await button('展开播放器').click()
    assert.equal(await audio.count(), 1)
    const paused = await audio.elementHandle()
    await button('最小化播放器').click()
    assert.equal(await audio.count(), 1)
    assert.equal(await page.evaluate(() => document.activeElement.id), 'music-toggle')
    await button('打开播放器').click()
    await button('播放音乐').waitFor()
    assert.equal(await audio.count(), 1)
    assert.ok(await paused.evaluate(track => track === document.querySelector('audio') &&
      track.paused && !track.loop && track.volume === 1 && Math.abs(track.currentTime - .1) < .01))
    await button('最小化播放器').click()
  })

  await context.test('reduced motion, ribbon picking, on-demand loading and drag threshold', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    requests.clear()
    await page.reload({ waitUntil: 'networkidle' })
    await ready()
    assert.equal(await page.locator('#skip').count(), 0)
    const photos = () => [...requests].filter(path => path.includes('/demo/') && path.endsWith('.webp'))
    assert.equal(photos().length, 10)
    assert.ok(photos().every(path => path.endsWith('-sm.webp')))
    await frame()
    await page.mouse.click(730, 170)
    assert.equal(await active.textContent(), 'First Snow')
    await page.waitForFunction(() => performance.getEntriesByType('resource')
      .filter(entry => entry.name.endsWith('-sm.webp')).length === 18)
    assert.ok(photos().every(path => path.endsWith('-sm.webp')))
    await frame()
    await page.mouse.click(121, 590)
    await viewer.waitFor()
    await page.locator('#photo').evaluate(image => image.decode())
    assert.ok(requests.has(url + 'demo/01.webp'))
    await page.keyboard.press('ArrowLeft')
    assert.equal(await page.locator('#count').textContent(), '10 / 10')
    await button('下一张').click()
    assert.equal(await page.locator('#count').textContent(), '1 / 10')
    await button('关闭相片').click()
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

  await context.test('only a blank tap steps back; dragging, scrolling and dialog content stay put', async () => {
    await page.reload({ waitUntil: 'networkidle' })
    await ready()
    assert.equal(await page.locator('#memories').count(), 0)
    assert.ok((await index.boundingBox()).y < 0)
    for (const name of ['First Snow', 'Getaways', 'Together', 'Christmas', 'After Hours']) {
      await choose(name)
      await page.mouse.move(80, 400)
      await page.mouse.down()
      await page.mouse.move(180, 420)
      await page.mouse.move(80, 400)
      await page.mouse.up()
      await page.mouse.down()
      await page.mouse.wheel(0, 120)
      await frame()
      await page.mouse.up()
      assert.equal(await active.textContent(), name)
      if (name === 'Getaways') {
        await page.click('#open')
        await page.click('#note')
        await page.click('#photo')
        assert.ok(await viewer.isVisible())
        await page.mouse.click(20, 480)
        await viewer.waitFor({ state: 'hidden' })
        assert.equal(await active.textContent(), name)
      }
      await page.mouse.click(80, 400)
      assert.equal(await active.count(), 0)
    }
  })

  await context.test('all ribbon markers stay clickable above an open collection', async () => {
    await page.reload({ waitUntil: 'networkidle' })
    await ready()
    await frame()
    await page.mouse.click(730, 170)
    for (const [left, top, name] of [
      [646, 240, 'Getaways'], [822, 290, 'Together'], [875, 389, 'Christmas'],
      [804, 507, 'After Hours'], [726, 168, 'First Snow'],
    ]) {
      await frame()
      await page.mouse.click(left, top)
      assert.equal(await active.textContent(), name)
    }
    await page.mouse.click(726, 168)
    assert.equal(await active.count(), 0)
  })

  await context.test('envelope picking and restoring a manually orbited and zoomed camera', async () => {
    await page.reload({ waitUntil: 'networkidle' })
    await ready()
    await frame()
    await page.mouse.move(828, 390)
    await page.getByRole('tooltip', { name: '有一封信，给你' }).waitFor()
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
    await choose('First Snow')
    await button('回到树前').click()
    assert.ok(adjusted.equals(await view()), 'Closing the collection must restore the camera')
    await choose('拆开这封信')
    await page.waitForSelector('#letter[data-letter-state=open]')
    await page.keyboard.press('Escape')
    assert.ok(adjusted.equals(await view()), 'Camera must return to the same framing')
  })

  await context.test('touch picks, orbit, pinch, orientation and WebGL recovery', async () => {
    const tab = await browser.newPage({
      isMobile: true, hasTouch: true, deviceScaleFactor: 3, reducedMotion: 'reduce',
      viewport: { width: 390, height: 844 },
    })
    try {
      const failures = []
      tab.on('pageerror', error => failures.push(error.message))
      const session = await tab.context().newCDPSession(tab)
      const touch = (type, ...points) => session.send('Input.dispatchTouchEvent', {
        type, touchPoints: points.map(([x, y], id) => ({ x, y, id })),
      })
      await tab.goto(url, { waitUntil: 'networkidle' })
      const canvas = tab.locator('canvas')
      assert.ok(await canvas.evaluate(element => element.width <= 390 * 1.35))
      const before = await canvas.screenshot()
      await touch('touchStart', [259, 340], [130, 440])
      await touch('touchMove', [300, 300], [80, 490])
      await touch('touchEnd')
      const zoomed = await canvas.screenshot()
      assert.ok(!zoomed.equals(before))
      await touch('touchStart', [260, 340])
      await touch('touchMove', [130, 360])
      await touch('touchEnd')
      assert.ok(!zoomed.equals(await canvas.screenshot()))
      assert.equal(await tab.isVisible('dialog[open], #collection'), false)
      await tab.reload({ waitUntil: 'networkidle' })
      await tab.evaluate(() => {
        window.retargetedClicks = 0
        document.querySelector('#viewer').addEventListener('click', () => window.retargetedClicks++)
      })
      await tab.touchscreen.tap(259, 340)
      assert.equal(await tab.evaluate(() => window.retargetedClicks), 0)
      await tab.waitForSelector('#viewer[open]')
      await tab.setViewportSize({ width: 844, height: 390 })
      await tab.tap('#viewer .close')
      await tab.setViewportSize({ width: 390, height: 844 })
      await tab.waitForFunction(() => document.querySelector('canvas').height > 900)
      await tab.touchscreen.tap(200, 295)
      await tab.waitForSelector('#collection')
      await tab.tap('#back')
      await canvas.evaluate(element => {
        window.loss = element.getContext('webgl2').getExtension('WEBGL_lose_context')
        window.loss.loseContext()
      })
      await tab.waitForSelector('#fallback')
      assert.ok(await tab.isVisible('#fallback nav'))
      assert.equal(await tab.getAttribute('main', 'data-scene-state'), 'lost')
      assert.equal(await tab.getAttribute('main', 'data-renderer'), 'fallback')
      await tab.tap('nav button:first-child')
      await tab.waitForSelector('#viewer[open]')
      await tab.tap('#viewer .close')
      await tab.evaluate(() => window.loss.restoreContext())
      await tab.waitForSelector('#fallback', { state: 'hidden' })
      await tab.waitForSelector('main[data-scene-state="interactive"][data-first-frame="true"] canvas')
      await tab.tap('#back')
      await tab.touchscreen.tap(259, 340)
      await tab.waitForSelector('#viewer[open]')
      assert.deepEqual(failures, [])
    } finally {
      await tab.close()
    }
  })
  await context.test('a startup preload failure reloads only once per entry', async () => {
    const tab = await browser.newPage({ reducedMotion: 'reduce', deviceScaleFactor: .5 })
    try {
      // Inject before boot resolves, including on the recovery load.
      await tab.addInitScript(() => {
        const listen = window.addEventListener
        window.addEventListener = function (type, ...args) {
          listen.call(this, type, ...args)
          if (type !== 'vite:preloadError') return
          window.addEventListener = listen
          queueMicrotask(() => {
            const attempts = Number(sessionStorage.attempts || 0) + 1
            sessionStorage.attempts = attempts
            if (attempts <= 2) window.unhandled = window.dispatchEvent(new Event(type, { cancelable: true }))
          })
        }
      })
      await tab.goto(url, { waitUntil: 'commit' })
      await tab.waitForFunction(() => Number(sessionStorage.attempts) >= 2 && document.querySelector('#startup-error')?.hidden)
      assert.deepEqual(await tab.evaluate(() => [Number(sessionStorage.attempts), window.unhandled,
        performance.getEntriesByType('navigation')[0].type]), [2, true, 'reload'])
    } finally {
      await tab.close()
    }
  })
  await context.test('reduced motion settles an in-flight intro and WebGL fallback keeps the index', async () => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.reload()
    await page.waitForSelector('main.arriving[inert] canvas')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForSelector('main:not(.arriving):not([inert])', { timeout: 3000 })
    await page.addInitScript(() => {
      const context = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : context.call(this, type, ...args)
      }
    })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.reload()
    await ready()
    assert.ok(await page.isVisible('#fallback'))
    assert.equal(await page.locator('main').getAttribute('data-renderer'), 'fallback')
    assert.equal(await page.locator('#fallback-title').textContent(), '圣诞树记忆')
    assert.ok(await page.isVisible('#fallback-tree'))
    assert.equal(await page.locator('#fallback nav button').count(), 5)
    assert.ok(await page.isVisible('#fallback nav'))
    assert.equal(await page.locator('#fallback .fallback-hotspot').count(), 3)
    assert.equal(await page.locator('main').getAttribute('data-scene-state'), 'reading')
    await page.locator('nav button:first-child').press('Enter')
    await viewer.waitFor()
    await page.keyboard.press('Escape')
    await viewer.waitFor({ state: 'hidden' })
    assert.ok(await page.evaluate(() => document.activeElement.matches('nav button:first-child')))
  })
  assert.deepEqual(errors, [])
})

test('100 synthetic memories load by page and open full resolution only on request', async context => {
  const outDir = await mkdtemp(join(tmpdir(), 'tree-gallery-'))
  const fixtureDir = await mkdtemp(join(tmpdir(), 'tree-gallery-fixtures-'))
  context.after(() => rm(outDir, { recursive: true, force: true }))
  context.after(() => rm(fixtureDir, { recursive: true, force: true }))
  await writeFile(join(fixtureDir, 'synthetic.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#163755"/></svg>')
  const config = { mode: 'demo', build: { outDir }, logLevel: 'error' }
  const groups = [{ id: 'winter', title: 'Winter', icon: 'snow' }]
  const memories = Array.from({ length: 100 }, (unusedMemory, index) => {
    const number = index + 1
    const path = `/synthetic/${number}`
    return {
      id: `winter-${number}`, title: `Winter ${number}`, date: '2026-01-01', groupId: 'winter', note: '',
      featured: number % 10 === 0, thumbnail: `${path}-thumb.webp`, medium: `${path}-medium.webp`,
      image: `${path}-full.webp`, type: 'live-photo', photoSrc: `${path}-still.webp`, videoSrc: `${path}.mov`,
    }
  })
  await build({ ...config, plugins: [{
    name: 'test-gallery',
    enforce: 'pre',
    load(id) {
      if (id.endsWith('/src/content/demo.ts')) return `export default ${JSON.stringify({ groups, memories })}`
    },
  }] })
  const server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } })
  context.after(() => server.close())
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH })
  context.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', deviceScaleFactor: .5 })
  const button = name => page.getByRole('button', { name, exact: true })
  const requests = []
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/synthetic/')) requests.push(pathname)
  })
  await page.route('**/synthetic/**', route => route.fulfill({
    path: join(fixtureDir, 'synthetic.svg'), contentType: 'image/svg+xml',
  }))
  await page.clock.install()
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  const expected = memories.filter(memory => memory.featured).map(memory => memory.thumbnail)
  assert.deepEqual(requests.toSorted(), expected.toSorted())
  const waitForThumbnails = async () => {
    while (new Set(requests).size < expected.length) await page.waitForEvent('request')
  }
  const checkPage = async number => {
    assert.equal(await page.textContent('#group-title'), `Winter · 100 张 · ${number} / 10`)
    assert.equal(await page.isVisible('#page-prev'), number > 1)
    assert.equal(await page.isVisible('#page-next'), number < 10)
    const current = memories.slice((number - 1) * 10, number * 10)
    expected.push(...current.filter(memory => !memory.featured).map(memory => memory.thumbnail))
    await waitForThumbnails()
    assert.deepEqual(requests.toSorted(), expected.toSorted())
  }
  await page.locator('main:not([inert]) #jump').press('Enter')
  await button('Winter').click()
  await checkPage(1)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await button('暂停动效').waitFor()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 2000))
  const next = button('下一页')
  await next.evaluate(button => button.click())
  await page.clock.runFor(96)
  assert.equal(await page.textContent('#group-title'), 'Winter · 100 张 · 2 / 10')
  await next.evaluate(button => button.click())
  await page.clock.resume()
  await checkPage(3)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await button('继续动效').waitFor()
  for (let number = 4; number <= 10; number++) {
    await next.click()
    await checkPage(number)
  }
  await page.mouse.click(1316, 590)
  await button('Play Motion Photo').waitFor()
  assert.equal(await page.textContent('#title'), 'Winter 100')
  assert.equal(await page.textContent('#count'), '100 / 100')
  const decode = () => page.locator('#photo').evaluate(image => image.decode())
  await decode()
  assert.equal(await page.getAttribute('#photo', 'src'), '/synthetic/100-medium.webp')
  assert.deepEqual(requests.slice(expected.length), ['/synthetic/100-medium.webp'])
  await button('查看原图').click()
  await decode()
  assert.equal(await page.getAttribute('#photo', 'src'), '/synthetic/100-full.webp')
  assert.equal(await page.getAttribute('video', 'src'), null)
  await button('关闭相片').click()
  assert.equal(await page.textContent('#group-title'), 'Winter · 100 张 · 10 / 10')
  await button('回到树前').click()
  assert.equal(await page.isVisible('#collection'), false)
  assert.equal(await page.locator('nav [aria-pressed=true]').count(), 0)
  assert.equal(await page.evaluate(() => document.activeElement.localName), 'canvas')
  assert.deepEqual(requests.slice(expected.length), ['/synthetic/100-medium.webp', '/synthetic/100-full.webp'])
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
  await page.locator('main:not([inert]) #jump').press('Enter')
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
  await page.getByRole('button', { name: 'Play Motion Photo' }).click()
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
