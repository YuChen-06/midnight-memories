import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { build } from 'vite'
import { inspectDemo, verifyConfig, verifyMapping, withoutEdgeScripts } from '../deploy/demo.mjs'

test('edge additions do not mask a stale application entry', () => {
  const html = '<body><script src="./assets/new.js"></script></body>'
  const beacon = '<script defer src="https://static.cloudflareinsights.com/beacon.min.js"></script>'
  const transformed = html.replace('</body>', `${beacon}\n</body>`)
  assert.equal(withoutEdgeScripts(transformed), html)
  assert.notEqual(withoutEdgeScripts(transformed.replace('new.js', 'old.js')), html)
})

test('Primary releases require the exact existing production mapping and single rollback version', () => {
  const service = 'christmas-tree-memory-demo'
  const domain = { hostname: 'christmas.ychub.xyz', environment: 'production', service }
  const stable = { version_id: 'aaaaaaaa-1111-2222-3333-123456789abc', percentage: 100 }
  assert.equal(verifyMapping([domain], [stable]), stable.version_id)
  for (const override of [{ service: 'other' }, { hostname: 'example.org' }, { environment: 'preview' }]) {
    assert.throws(() => verifyMapping([{ ...domain, ...override }], [stable]))
  }
  for (const versions of [[], [stable, stable], [{ ...stable, percentage: 50 }], [{ ...stable, version_id: '' }]]) {
    assert.throws(() => verifyMapping([domain], versions))
  }
  const config = JSON.parse(readFileSync('wrangler.tree.jsonc'))
  verifyConfig(config)
  for (const override of [{ name: service }, { kv_namespaces: [] }, { vars: {} }, { routes: [{ pattern: 'example.org', custom_domain: true }] }, { assets: { directory: './dist-personal' } }, { routes: [] }, { main: 'other.js' }]) {
    assert.throws(() => verifyConfig({ ...config, ...override }))
  }
})

test('the demo inventory rejects extra files, links, private imports and changed illustrations', async context => {
  const outDir = mkdtempSync(join(tmpdir(), 'public-release-'))
  context.after(() => rmSync(outDir, { recursive: true, force: true }))
  await build({ mode: 'demo', logLevel: 'silent', build: { outDir } })
  const files = inspectDemo(outDir)
  assert.throws(() => inspectDemo(outDir, 'primary'), /Wrong experience/)
  assert.ok(files.has('demo/50-sm.webp') && files.has('three-license.txt'))
  const task = join(outDir, 'hand-v1/hand_landmarker.task')
  const model = readFileSync(task)
  writeFileSync(task, 'wrong model')
  assert.throws(() => inspectDemo(outDir), /Unreviewed hand asset/)
  writeFileSync(task, model)
  const extra = join(outDir, 'assets/extra-12345678.js')
  for (const value of ['private/manifest.ts', 'SoftAccessGate', 'local-track.mp3', '/score.mp3', '/score.json', '/api/session', 'pin=' + '0'.repeat(9), JSON.stringify({ pin: '1'.repeat(9) }), '/api/unlock', 'https://example.org/photo', 'getUserMedia(navigator.mediaDevices)']) {
    writeFileSync(extra, value)
    assert.throws(() => inspectDemo(outDir), /Private or remote/)
  }
  rmSync(extra)
  const fake = join(outDir, 'assets/connect-fake1234.js')
  writeFileSync(fake, 'navigator.mediaDevices.getUserMedia({video:true})')
  assert.throws(() => inspectDemo(outDir), /Unexpected camera adapter/)
  rmSync(fake)
  symlinkSync('../index.html', extra)
  assert.throws(() => inspectDemo(outDir), /link/)
  rmSync(extra)
  writeFileSync(join(outDir, 'demo/01.webp'), 'changed')
  assert.throws(() => inspectDemo(outDir), /Unreviewed/)
})

test('public guard rejects the protected service, mismatched domain and split traffic', async () => {
  const { verifyTreeMapping } = await import('../deploy/tree.mjs')
  const domain = { hostname: 'tree.ychub.xyz', service: 'midnight-memories-tree-public', environment: 'production' }
  const version = { version_id: 'aaaaaaaa-1111-2222-3333-123456789abc', percentage: 100 }
  assert.equal(verifyTreeMapping([domain], [version]), version.version_id)
  for (const change of [{ service: 'christmas-tree-memory-demo' }, { hostname: 'example.org' }]) {
    assert.throws(() => verifyTreeMapping([{ ...domain, ...change }], [version]))
  }
  assert.throws(() => verifyTreeMapping([domain], [{ ...version, percentage: 99 }]))
})

test('public synthetic audio and movies stream exact single ranges even on full Assets responses', async () => {
  const { default: worker, lengths } = await import('../deploy/tree-worker.js')
  for (const [path, size] of lengths) {
    const bytes = readFileSync('public' + path)
    assert.equal(size, bytes.length)
    const env = { ASSETS: { fetch(request) {
      assert.equal(request.headers.has('Cookie'), false)
      assert.equal(request.headers.has('Authorization'), false)
      return new Response(bytes)
    } } }
    for (const [range, start, end] of [['0-3', 0, 3], ['12345-13000', 12345, 13000], ['-10', size - 10, size - 1], [size + '-', size, size]]) {
      const response = await worker.fetch(new Request('https://example.org' + path, {
        headers: { Range: 'bytes=' + range, Cookie: 'fixture', Authorization: 'fixture' },
      }), env)
      assert.equal(response.status, start === size ? 416 : 206)
      assert.equal(response.headers.get('Content-Range'), 'bytes ' + (start === size ? '*' : start + '-' + end) + '/' + size)
      if (start !== size) assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes.subarray(start, end + 1))
    }
  }
})
