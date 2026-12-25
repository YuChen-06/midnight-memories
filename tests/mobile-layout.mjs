import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { preview } from 'vite'

test('synthetic mobile layouts keep long copy scrollable and actions reachable', async context => {
  const server = await preview({ mode: 'demo', preview: { host: '127.0.0.1', port: 0 } })
  context.after(() => server.close())
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH })
  context.after(() => browser.close())
  const tab = await browser.newPage({ isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: 2 })
  await tab.goto(server.resolvedUrls.local[0])
  await tab.waitForSelector('main:not([inert]) canvas')
  async function reach(selector) {
    const control = tab.locator(selector)
    const rect = await control.boundingBox()
    const { width, height } = tab.viewportSize()
    assert.ok(rect && rect.width >= 44 && rect.height >= 44 && rect.x >= 0 && rect.y >= 0 &&
      rect.x + rect.width <= width && rect.y + rect.height <= height, `${width} × ${height} ${selector} ${JSON.stringify(rect)}`)
    await control.tap()
  }
  async function scroll(selector, child) {
    const result = await tab.locator(selector).evaluate((element, child) => {
      element.querySelector(child).textContent = 'Snow '.repeat(500) + 'x'.repeat(200)
      element.scrollTop = element.scrollHeight
      return { top: element.scrollTop, height: element.clientHeight, total: element.scrollHeight,
        overflow: element.scrollWidth - element.clientWidth, horizontal: document.documentElement.scrollWidth - innerWidth }
    }, child)
    assert.ok(result.top > 0 && result.top + result.height >= result.total - 1 && result.overflow <= 1 &&
      result.horizontal <= 0, `${selector} ${tab.viewportSize().width} ${JSON.stringify(result)}`)
  }
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [768, 1024]]) {
    await tab.setViewportSize({ width, height })
    const session = await tab.context().newCDPSession(tab)
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets: width > height
      ? { left: 44, right: 44, bottom: 16 } : { top: 32, bottom: 24 } })
    await tab.locator('#jump').press('Enter')
    await tab.tap('nav button:first-child')
    await reach('#open')
    const fits = await tab.locator('.print').evaluate(frame => {
      frame.style.setProperty('--media-ratio', String(9 / 16))
      const box = frame.getBoundingClientRect()
      return box.top >= 0 && box.bottom <= innerHeight && Math.abs(frame.clientWidth / frame.clientHeight - 9 / 16) < .01
    })
    assert.ok(fits, 'Portrait must fit at ' + width)
    const overflow = await tab.locator('#viewer-copy').evaluate(async copy => {
      const note = copy.querySelector('#note')
      note.hidden = false
      note.textContent = '雪花'
      copy.querySelector('#title').hidden = true
      await document.fonts.ready
      const extra = copy.scrollHeight - copy.clientHeight
      const style = () => {
        const { fontFamily, fontSize, fontWeight, color } = getComputedStyle(note)
        return [fontFamily, fontSize, fontWeight, color, getComputedStyle(note, '::after').content]
      }
      const short = style()
      note.textContent = 'Winter 31，星光点点…~'
      const long = style()
      note.textContent = ''
      return { extra, short, long, empty: getComputedStyle(note, '::after').content }
    })
    assert.deepEqual(overflow.short, overflow.long)
    assert.match(overflow.short[0], /WenKai/)
    assert.notEqual(overflow.short[4], 'none')
    assert.equal(overflow.empty, 'none')
    assert.equal(overflow.extra, 0, 'Short note must fit at ' + width)
    await scroll('#viewer-copy', '#note')
    await reach('#next')
    await reach('#viewer .close')
    await reach('#back')
    await tab.locator('#jump').press('Enter')
    await tab.tap('#invitation')
    await tab.waitForSelector('#letter[data-letter-state=open]')
    const paper = await tab.locator('.letter-paper').boundingBox()
    const margin = width > height ? 56 : 12
    assert.ok(paper && paper.x >= margin - 1 && paper.x + paper.width <= width - margin + 1 &&
      Math.abs(paper.x * 2 + paper.width - width) <= 1, 'Paper must stay centered inside both safe edges: ' + JSON.stringify(paper))
    await scroll('.letter-paper', '#letter-body')
    await reach('#letter .close')
    await reach('#music-toggle')
    await tab.waitForSelector('[data-action=close]')
    await reach('[data-action=close]')
    await session.detach()
  }
})
