import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { build, preview } from 'vite'

test('floating music player on Pages', async context => {
  const config = { mode: 'pages', build: { outDir: 'dist' }, logLevel: 'error' }
  if (process.env.MM_PAGES_BUILT !== '1') {
    const outDir = await mkdtemp(join(tmpdir(), 'tree-music-'))
    context.after(() => rm(outDir, { recursive: true, force: true }))
    config.build.outDir = outDir
    await build(config)
  }
  const server = await preview({ ...config, base: '/midnight-memories/', preview: { host: '127.0.0.1', port: 0 } })
  context.after(() => server.close())
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, args: ['--autoplay-policy=no-user-gesture-required'],
  })
  context.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: .5, reducedMotion: 'reduce', hasTouch: true,
  })
  const requests = []
  const errors = []
  page.on('request', request => requests.push(request.url()))
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('main:not([inert]) #music-toggle')
  const player = page.locator('.music-player')
  const toggle = page.locator('#music-toggle')
  const meta = player.locator('.music-player__meta')
  const button = name => page.getByRole('button', { name, exact: true })
  const stable = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const checkPosition = async () => {
    await stable()
    const box = await player.boundingBox()
    const bounds = await page.locator('#music').boundingBox()
    assert.ok(box.x >= bounds.x - .1 && box.y >= bounds.y - .1 &&
      box.x + box.width <= bounds.x + bounds.width + .1 && box.y + box.height <= bounds.y + bounds.height + .1)
    for (const selector of ['#collection', '.tools', '#hand-preview']) {
      const other = await page.locator(selector).boundingBox()
      if (other) assert.ok(box.x >= other.x + other.width || box.y >= other.y + other.height ||
        box.x + box.width <= other.x || box.y + box.height <= other.y, `overlap with ${selector}`)
    }
    assert.ok(await player.evaluate(root => root.scrollWidth <= root.clientWidth))
    return box
  }
  await context.test('first visit plays one track, pause survives help, collapse preserves playback, close releases it', async () => {
    const box = await checkPosition()
    assert.ok(box.x < 60 && box.y > 720)
    assert.equal(await toggle.getAttribute('aria-label'), '展开播放器')
    assert.equal(await player.locator('strong').textContent(), 'Midnight snowfall')
    await page.waitForFunction(() => document.querySelector('audio')?.currentTime > 0)
    assert.equal(await page.isVisible('#music-controls'), false)
    assert.equal(requests.filter(path => path.endsWith('/midnight-memories/demo/snowfall.mp3')).length, 1)
    await button('暂停音乐').click()
    await page.click('#help')
    await page.keyboard.press('Escape')
    await page.locator('#instructions').waitFor({ state: 'hidden' })
    assert.ok(await page.locator('audio').evaluate(audio => audio.paused))
    await button('播放音乐').click()
    await button('展开播放器').click()
    const expanded = await checkPosition()
    await page.getByLabel('音量').press('Home')
    await button('取消静音').click()
    assert.deepEqual(await checkPosition(), expanded)
    await button('收起播放器').click()
    assert.ok(await page.locator('audio').evaluate(audio => !audio.paused && audio.loop))
    await button('展开播放器').click()
    await button('单曲循环').click()
    const audio = await page.locator('audio').elementHandle()
    assert.ok(await audio.evaluate(node => !node.loop))
    await button('关闭播放器').click()
    assert.ok(await audio.evaluate(node => !node.isConnected && !node.hasAttribute('src') && node.paused))
    assert.equal(await page.evaluate(() => document.activeElement.id), 'music-toggle')
    await button('打开播放器').click()
    await button('关闭播放器').waitFor()
    assert.equal(await page.locator('audio').getAttribute('src'), null)
  })
  await context.test('free drop, independent controls, keyboard steps, reset and capture loss', async () => {
    const initial = await checkPosition()
    const slider = await page.getByLabel('音量').boundingBox()
    await page.mouse.move(slider.x + 4, slider.y + 12)
    await page.mouse.down()
    await page.mouse.move(1000, 120)
    await page.mouse.up()
    assert.deepEqual(await checkPosition(), initial)
    for (const [left, top, offset] of [[560, 375, 76], [294, 523, 3]]) {
      const box = await checkPosition()
      await page.mouse.move(box.x + offset, box.y + 26)
      await page.mouse.down()
      await page.mouse.move(left + offset, top + 26)
      await page.mouse.up()
      await page.waitForTimeout(500)
      const dropped = await checkPosition()
      assert.ok(Math.abs(dropped.x - left) < 2 && Math.abs(dropped.y - top) < 2)
    }
    await meta.press('ArrowDown')
    assert.ok(Math.abs((await checkPosition()).y - 547) < 2)
    await button('复位播放器').click()
    assert.deepEqual(await checkPosition(), initial)
    await meta.press('ArrowRight')
    assert.ok(Math.abs((await checkPosition()).x - initial.x - 24) < 2)
    await meta.press('Home')
    assert.deepEqual(await checkPosition(), initial)
    const grip = await meta.boundingBox()
    await page.mouse.move(grip.x + 16, grip.y + 16)
    await page.mouse.down()
    await page.mouse.move(880, 440)
    assert.ok((await checkPosition()).x > 700)
    await player.evaluate(element => element.releasePointerCapture(1))
    await page.mouse.move(960, 460)
    await page.mouse.up()
    assert.deepEqual(await checkPosition(), initial)
  })
  await context.test('touch hold, cancellation, orientation and safe-area insets', async () => {
    const session = await page.context().newCDPSession(page)
    const touch = (type, point) => session.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] })
    await button('收起播放器').tap()
    await page.setViewportSize({ width: 390, height: 844 })
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 32, bottom: 24 } })
    const initial = await checkPosition()
    assert.ok(initial.y + initial.height <= 844 - 24)
    const grip = await meta.boundingBox()
    const start = { x: grip.x + 16, y: grip.y + 16 }
    await touch('touchStart', start)
    await touch('touchMove', { x: 365, y: 145 })
    await touch('touchEnd')
    assert.deepEqual(await checkPosition(), initial)
    for (const end of ['touchCancel', 'touchEnd']) {
      await touch('touchStart', start)
      await page.waitForSelector('.music-player[data-dragging]')
      await touch('touchMove', { x: start.x + 54, y: 320 })
      assert.ok((await checkPosition()).y < 340)
      await touch(end)
      if (end === 'touchCancel') assert.deepEqual(await checkPosition(), initial)
    }
    const moved = await checkPosition()
    assert.ok(Math.abs(moved.x - initial.x - 54) < 2 && Math.abs(moved.y - initial.y - (320 - start.y)) < 2)
    const panel = page.locator('#hand-preview')
    await panel.evaluate(node => {
      node.hidden = false
      node.style.width = '146px'
      node.style.height = '150px'
    })
    const previewBox = await panel.boundingBox()
    await touch('touchStart', { x: moved.x + 80, y: moved.y + 25 })
    await page.waitForSelector('.music-player[data-dragging]')
    await touch('touchMove', { x: 220, y: 85 })
    await touch('touchEnd')
    const shifted = await checkPosition()
    assert.ok(Math.abs(shifted.y - previewBox.y - previewBox.height - 6) < 2)
    await panel.evaluate(node => {
      node.hidden = true
      node.style.width = ''
      node.style.height = ''
    })
    await button('展开播放器').tap()
    await button('收起播放器').waitFor()
    await page.setViewportSize({ width: 844, height: 390 })
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 44, right: 44, bottom: 16 } })
    const rotated = await checkPosition()
    assert.ok(rotated.x > 100 && rotated.x + rotated.width < 800 && rotated.y > 40)
    await meta.press('Home')
    assert.ok((await checkPosition()).x >= 44)
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 24 } })
    await page.setViewportSize({ width: 320, height: 568 })
    await checkPosition()
    await page.focus('#jump')
    await page.keyboard.press('Enter')
    await page.tap('nav button:first-child')
    await page.waitForSelector('#collection')
    await checkPosition()
    await button('收起播放器').tap()
    await meta.press('ArrowRight')
    await checkPosition()
    await page.tap('#back')
    await button('展开播放器').tap()
    await button('关闭播放器').tap()
    assert.equal(await page.locator('audio').count(), 0)
    assert.deepEqual(errors, [])
    await session.detach()
  })
  await context.test('a new visit retries blocked playback once on a trusted scene click, then stays manual', async () => {
    await page.addInitScript(() => {
      const play = HTMLAudioElement.prototype.play
      window.attempts = 0
      HTMLAudioElement.prototype.play = function () {
        if (++window.attempts <= 2) return Promise.reject(new DOMException('', 'NotAllowedError'))
        return play.call(this)
      }
    })
    await page.reload()
    await page.waitForSelector('main:not([inert]) #music-toggle')
    await button('播放音乐').waitFor()
    assert.equal(await page.evaluate(() => window.attempts), 1)
    await page.locator('canvas').dispatchEvent('click')
    assert.equal(await page.evaluate(() => window.attempts), 1)
    await page.mouse.click(12, 185)
    await page.mouse.click(12, 185)
    assert.equal(await page.evaluate(() => window.attempts), 2)
    assert.ok(await page.locator('audio').evaluate(audio => audio.paused))
    await button('播放音乐').click()
    await page.waitForFunction(() => document.querySelector('audio')?.currentTime > 0)
    assert.equal(await page.evaluate(() => window.attempts), 3)
    assert.deepEqual(errors, [])
  })
  await context.test('animated controls reverse, help restores focus and accessibility settings remove blur', async () => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const audio = await page.locator('audio').elementHandle()
    const controls = page.locator('#music-controls')
    await toggle.press('Enter')
    await toggle.press('Enter')
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
    assert.ok(await controls.evaluate(node => node.inert))
    await controls.waitFor({ state: 'hidden' })
    await toggle.press('Enter')
    await page.waitForFunction(() => document.querySelector('#music-controls').clientHeight === 88)
    assert.ok(await controls.evaluate(node => !node.inert && [...node.querySelectorAll('button, input')]
      .every(control => control.clientHeight >= 44)))
    await checkPosition()
    assert.ok(await audio.evaluate(node => node === document.querySelector('audio') && !node.paused))
    const help = page.locator('#help')
    const guide = page.locator('#instructions')
    for (const [width, height] of [[320, 568], [844, 390]]) {
      await page.setViewportSize({ width, height })
      await help.press('Enter')
      await page.waitForFunction(() => document.querySelector('#instructions').style.opacity === '1')
      const box = await guide.boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height)
      await page.mouse.click(box.x + 7, box.y + box.height / 2)
      assert.ok(await guide.isVisible())
      if (width === 320) await page.keyboard.press('Escape')
      else await page.mouse.click(3, 3)
      await guide.waitFor({ state: 'hidden' })
      assert.equal(await page.evaluate(() => document.activeElement.id), 'help')
    }
    const session = await page.context().newCDPSession(page)
    for (const [name, value] of [['prefers-reduced-transparency', 'reduce'], ['prefers-contrast', 'more']]) {
      await session.send('Emulation.setEmulatedMedia', { features: [{ name, value }] })
      assert.ok(await page.evaluate(query => matchMedia(query).matches, '(' + name + ': ' + value + ')'))
      assert.ok(await page.evaluate(() => [...document.querySelectorAll('.tools, .music-player, #instructions, #hand-info')]
        .every(node => getComputedStyle(node).backdropFilter === 'none' && getComputedStyle(node, '::before').content === 'none')))
    }
    await session.detach()
    assert.deepEqual(errors, [])
  })
})
