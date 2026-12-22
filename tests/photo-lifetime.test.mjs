import { test } from 'node:test'
import assert from 'node:assert/strict'
import { recentPhotos } from '../src/app/RecentPhotos.ts'
import { createPreviews } from '../src/scene/ornaments/previews.ts'

const photo = (edge = 2000) => ({
  naturalWidth: edge, naturalHeight: edge, alive: true,
  removeAttribute(attr) { assert.equal(attr, 'src'); this.alive = false },
})

test('recent photos renew on leaving, reject stale deadlines and release on logout', t => {
  let now = 0
  t.mock.method(performance, 'now', () => now)
  const tasks = []
  t.mock.method(globalThis, 'setTimeout', fn => { tasks.push(fn); return tasks.length })
  t.mock.method(globalThis, 'clearTimeout', () => {})
  const cache = recentPhotos(false)
  const first = photo()
  cache.keep('a', first)
  now = 9900
  assert.equal(cache.take('a'), first)
  now += 25000
  cache.keep('a', first)
  tasks[0]()
  assert.ok(first.alive)
  now += 10100
  assert.equal(cache.take('a'), undefined)
  assert.ok(!first.alive)
  const second = photo()
  cache.keep('a', second)
  tasks.at(-1)()
  assert.ok(!second.alive)
  const last = photo()
  cache.keep('a', last)
  cache.clear()
  assert.ok(!last.alive)
  assert.equal(cache.take('a'), undefined)
})

test('decoded pixel budget, oldest first, small devices keep one', () => {
  for (const constrained of [true, false]) {
    const cache = recentPhotos(constrained)
    const images = [photo(), photo(), photo(), photo(), photo(5000)]
    images.forEach((img, i) => cache.keep(String(i), img))
    assert.deepEqual(images.map(i => i.alive), [false, !constrained, !constrained, true, false])
    cache.clear()
  }
})

test('preview demand, reversal, late decode, timeout, bounded retry, disposal', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  const requests = [], changes = []
  const previous = { Image: globalThis.Image, window: globalThis.window, document: globalThis.document }
  globalThis.Image = class {
    naturalWidth = 200
    naturalHeight = 200
    set src(url) { this.url = url; requests.push(this) }
    removeAttribute() { this.cancelled = true }
    decode() { return Promise.resolve() }
  }
  globalThis.window = new EventTarget()
  globalThis.document = { querySelector: () => null }
  t.after(() => Object.assign(globalThis, previous))
  const memories = [...'abcdefghij'].map(thumbnail => ({ thumbnail, featured: thumbnail === 'a', groupId: 'g' }))
  const queue = createPreviews({ groups: [{ id: 'g' }], memories }, url => changes.push(url))
  t.after(() => queue.dispose())
  requests[0].onload()
  await Promise.resolve()
  queue.warm()
  assert.equal(requests.length, 2)
  const pending = requests[1]
  queue.prepare([...'bcdef'])
  assert.equal(requests.length, 5)
  assert.equal(pending.cancelled, undefined)
  pending.onload()
  queue.prepare(['g'])
  assert.ok(pending.cancelled)
  queue.prepare(['b'])
  const current = requests.at(-1)
  await Promise.resolve()
  assert.equal(queue.ready.has('b'), false)
  current.onload()
  await Promise.resolve()
  assert.equal(queue.ready.get('b'), current)
  queue.prepare(['f'])
  requests.at(-1).onerror()
  const attempts = () => requests.filter(r => r.url === 'f').length
  const next = attempts()
  t.mock.timers.tick(12000)
  assert.equal(queue.failed.has('f'), true)
  assert.equal(attempts(), next)
  assert.ok(queue.retry('f'))
  requests.at(-1).onload()
  await Promise.resolve()
  assert.equal(changes.filter(x => x === 'f').length, 2)
  queue.pause(true)
  queue.prepare(['h'])
  const count = requests.length
  t.mock.timers.tick(30000)
  assert.equal(requests.length, count)
  queue.pause(false)
  assert.equal(requests.at(-1).url, 'h')
  requests.at(-1).onload()
  queue.dispose()
  await Promise.resolve()
  assert.equal(queue.ready.size, 0)
  assert.ok(!changes.includes('h'))
})
