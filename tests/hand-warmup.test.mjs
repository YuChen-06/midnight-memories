import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHandWarmup } from '../src/features/hand-control/warmup.ts'

test('hand warmup uses the Pages base path and reuses one in-flight fetch batch', async () => {
  const old = { document: globalThis.document, window: globalThis.window, fetch: globalThis.fetch }
  const calls = []
  globalThis.document = { hidden: false, baseURI: 'https://example.test/midnight-memories/' }
  globalThis.window = {}
  globalThis.fetch = async (url, options) => {
    calls.push([String(url), options.cache, options.credentials])
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) }
  }
  try {
    const control = new AbortController()
    const warmup = createHandWarmup(control.signal)
    const first = warmup.start()
    assert.strictEqual(first, warmup.start())
    assert.equal(await first, true)
    assert.deepEqual(calls.map(call => call[0]), [
      'https://example.test/midnight-memories/hand-v1/vision_bundle.mjs',
      'https://example.test/midnight-memories/hand-v1/wasm/vision_wasm_module_internal.js',
      'https://example.test/midnight-memories/hand-v1/wasm/vision_wasm_module_internal.wasm',
      'https://example.test/midnight-memories/hand-v1/hand_landmarker.task',
    ])
    assert.ok(calls.every(call => call[1] === 'force-cache' && call[2] === 'same-origin'))
    warmup.dispose()
  } finally {
    globalThis.document = old.document
    globalThis.window = old.window
    globalThis.fetch = old.fetch
  }
})
