import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHandWarmup } from '../src/features/hand-control/warmup.ts'

function setup(t, mode = 'pages') {
  const baseURI = 'https://example.test/midnight-memories/'
  const idle = new Map()
  const env = {
    document: { hidden: false, baseURI }, location: new URL(baseURI),
    window: {
      requestIdleCallback: fn => idle.set(fn, fn) && fn,
      cancelIdleCallback: fn => idle.delete(fn),
    },
    fetch: t.mock.fn(async () => new Response('ok')),
  }
  for (const [key, value] of Object.entries(env)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key])
  }
  const parent = new AbortController()
  return { warm: createHandWarmup(parent.signal, mode), parent, idle, fetch: env.fetch.mock }
}

test('one Pages batch matches module and binary credentials and remains reusable', async t => {
  const { warm, fetch } = setup(t)
  const first = warm.start()
  assert.equal(warm.start(), first)
  assert.equal(await first, true)
  assert.equal(warm.start(), first)
  assert.deepEqual(fetch.calls.map(({ arguments: [url, options] }) => [url.href, options.credentials]), [
    ['vision_bundle.mjs', 'same-origin'], ['wasm/vision_wasm_module_internal.js', 'same-origin'],
    ['wasm/vision_wasm_module_internal.wasm', 'omit'], ['hand_landmarker.task', 'omit'],
  ].map(([path, credentials]) => [document.baseURI + 'hand-v1/' + path, credentials]))
  assert.ok(fetch.calls.every(({ arguments: [, o] }) => o.cache === 'force-cache' && o.priority === 'low'))
})

test('primary skips speculation entirely', t => {
  const { warm, idle, fetch } = setup(t, 'primary')
  warm.schedule()
  assert.equal(warm.start(), undefined)
  assert.equal(idle.size + fetch.callCount(), 0)
})

test('no-store on the bundle prevents binary downloads and further attempts', async t => {
  const { warm, fetch } = setup(t)
  fetch.mockImplementationOnce(async () => new Response('', { headers: { 'Cache-Control': 'private, No-Store' } }))
  assert.equal(await warm.start(), false)
  assert.equal(warm.start(), undefined)
  assert.equal(fetch.callCount(), 1)
})

test('cancellation, late failure and retry leave the new batch intact', async t => {
  const { warm, idle, fetch, parent } = setup(t)
  warm.schedule()
  warm.schedule()
  assert.equal(idle.size, 1)
  warm.cancel()
  assert.equal(idle.size, 0)
  const pending = Promise.withResolvers()
  fetch.mockImplementationOnce(() => pending.promise)
  const first = warm.start()
  warm.cancel()
  assert.ok(fetch.calls[0].arguments[1].signal.aborted)
  fetch.mockImplementationOnce(async () => new Response('', { status: 503 }))
  assert.equal(await warm.start(), false)
  const retry = warm.start()
  pending.reject(new Error('late'))
  assert.equal(await first, false)
  assert.equal(await retry, true)
  assert.equal(warm.start(), retry)
  parent.abort()
  warm.schedule()
  assert.equal(idle.size, 0)
})
