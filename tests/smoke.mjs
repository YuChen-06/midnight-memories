import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { build, preview } from 'vite'
import demo from '../src/content/demo.ts'

test('two-page album fetches the last print only on demand and returns to the tree', async context => {
  const outDir = await mkdtemp(join(tmpdir(), 'tree-smoke-'))
  context.after(() => rm(outDir, { recursive: true, force: true }))
  const groups = demo.groups.slice(0, 1)
  const memories = demo.memories.slice(0, 11).map((memory, index) => ({
    ...memory, groupId: groups[0].id, featured: index === 0,
    thumbnail: '.' + memory.thumbnail, image: '.' + memory.image,
  }))
  const config = { mode: 'pages', build: { outDir }, logLevel: 'error' }
  await build({ ...config, plugins: [{ name: 'short-album', enforce: 'pre', load(id) {
    if (id.endsWith('/src/content/demo.ts')) return 'export default ' + JSON.stringify({ groups, memories })
  } }] })
  const server = await preview({ ...config, base: '/midnight-memories/', preview: { host: '127.0.0.1', port: 0 } })
  context.after(() => server.close())
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH })
  context.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce', deviceScaleFactor: .5 })
  const base = server.resolvedUrls.local[0]
  const requests = new Set()
  page.on('request', request => requests.add(request.url()))
  await page.goto(base)
  await page.waitForSelector('main:not([inert]) canvas')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await page.click('#index nav button')
  assert.match(await page.textContent('#group-title'), /1 \/ 2$/)
  const last = new URL(memories.at(-1).thumbnail, base).href
  assert(!requests.has(last))
  const loaded = page.waitForResponse(last)
  await page.click('#page-next')
  assert((await loaded).ok())
  assert(!requests.has(new URL(memories.at(-1).image, base).href))
  await page.click('#open')
  await page.waitForSelector('#viewer[open]')
  assert.equal(await page.textContent('#title'), memories.at(-1).title)
  await page.keyboard.press('Escape')
  assert.match(await page.textContent('#group-title'), /2 \/ 2$/)
  await page.click('#page-prev')
  assert.match(await page.textContent('#group-title'), /1 \/ 2$/)
  await page.mouse.click(65, 290)
  assert(!await page.isVisible('#collection'))
})
