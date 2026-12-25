import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { inventory } from '../deploy/demo.mjs'

test('frozen Pages subpath supports touch, keyboard and independent reading', async t => {
  const before = inventory('pages')
  const server = await preview({ mode: 'pages', base: '/midnight-memories/', preview: { host: '127.0.0.1', port: 0 } })
  t.after(() => server.close())
  const url = server.resolvedUrls.local[0]
  assert.equal(new URL(url).pathname, '/midnight-memories/')
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH })
  t.after(() => browser.close())
  for (const failure of ['null', 'throw']) {
    const page = await browser.newPage({ hasTouch: true, reducedMotion: 'reduce', viewport: { width: 320, height: 640 } })
    await page.addInitScript(mode => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        if (type !== 'webgl2') return get.call(this, type, ...args)
        if (mode === 'throw') throw new Error('Simulated initialization failure')
        return null
      }
    }, failure)
    await page.goto(url)
    await page.waitForSelector('main[data-scene-state="reading"] #fallback-tree')
    assert.equal(await page.locator('#code, #hand:visible').count(), 0)
    await page.tap('[data-fallback-group="0"]')
    for (let index = 2; index <= 6; index++) {
      await page.tap('#next')
      if (index !== 3 && index !== 6) continue
      const clip = page.locator('#live video')
      await clip.waitFor({ state: 'attached' })
      assert.equal(await clip.getAttribute('src'), null)
      await page.tap('#live button:first-of-type')
      await page.waitForFunction(() => document.querySelector('#live video')?.currentTime > 0)
      assert.equal(new URL(await clip.evaluate(v => v.currentSrc)).pathname, `/midnight-memories/demo/0${index}.mp4`)
    }
    await page.tap('#viewer .close')
    await page.locator('#fallback nav button').nth(3).tap()
    await page.tap('#read-next')
    assert.equal(await page.textContent('#count'), '11 / 12')
    await page.tap('#read-prev')
    await page.tap('#viewer .close')
    await page.tap('[data-fallback-group="1"]')
    await page.waitForSelector('#viewer[open]')
    assert.equal(await page.textContent('#title'), 'Rosewater')
    await page.tap('#next')
    assert.equal(await page.textContent('#title'), 'Northern Lights')
    await page.tap('#viewer .close')
    await page.locator('[data-fallback-group="1"]').press('Enter')
    await page.waitForSelector('#viewer[open]')
    await page.keyboard.press('Escape')
    assert.equal(await page.getAttribute('[data-fallback-letter]', 'aria-label'), '打开信')
    await page.tap('[data-fallback-letter]')
    await page.waitForSelector('#letter[data-letter-state=open]')
    assert.match(await page.textContent('#letter-body'), /winter world/)
    await page.keyboard.press('Escape')
    await page.locator('[data-fallback-letter]:focus').waitFor()
    await page.close()
  }
  for (const script of ['index', 'three-core']) {
    const page = await browser.newPage({ reducedMotion: 'reduce' })
    await page.route('**/assets/' + script + '-*.js', route => route.abort())
    await page.goto(url)
    await page.click('#startup-read')
    await page.locator('summary').filter({ hasText: 'Getaways' }).click()
    await page.waitForFunction(() => document.querySelector('details[open] img')?.naturalWidth > 0)
    assert.match(await page.innerText('details[open]'), /Rosewater/)
    await page.locator('summary').last().click()
    assert.match(await page.innerText('details:last-child'), /winter world/)
    await page.goto(url)
    await page.unrouteAll()
    await page.click('#startup-retry')
    await page.waitForSelector('main:not([inert]) :is(canvas, #fallback):visible')
    await page.close()
  }
  assert.deepEqual(inventory('pages'), before)
})

test('movies belong to the open visit and album pages stay separate from detail arrows', async t => {
  const server = await preview({ mode: 'pages', base: '/midnight-memories/', preview: { host: '127.0.0.1', port: 0 } })
  t.after(() => server.close())
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  let movies = 0
  page.on('request', r => { if (r.url().endsWith('06.mp4')) movies++ })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('main[data-scene-state=interactive]:not([inert])')
  const choose = async i => { await page.locator('#jump').press('Enter'); await page.locator('#index nav button').nth(i).click() }
  await choose(3)
  await page.waitForTimeout(1300)
  assert.match(await page.textContent('#group-title'), /12 项 · 第 1\/2 页/)
  await page.keyboard.press('PageDown')
  await page.waitForTimeout(420)
  assert.ok(await page.isHidden('#page-next'))
  await page.click('#open')
  assert.equal(await page.textContent('#count'), '11 / 12')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#viewer', { state: 'hidden' })
  assert.match(await page.textContent('#group-title'), /1\/2 页/)
  await page.click('#back')
  await choose(0)
  await page.click('#open')
  for (let i = 0; i < 4; i++) await page.click('#next')
  assert.equal(movies, 0)
  await page.click('#next')
  await page.waitForFunction(() => {
    const v = document.querySelector('#live video')
    return v && !v.hidden && !v.paused && v.currentTime > 0 && v.playbackRate === 1 && !v.loop
  })
  assert.ok(movies > 0)
  await page.click('#next')
  assert.equal(await page.locator('#live video').count(), 0)
})
