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

test('public releases require the exact existing production mapping and single rollback version', () => {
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
  const config = { name: service, assets: { directory: './dist-demo' }, workers_dev: true }
  verifyConfig(config)
  for (const override of [{ name: 'other' }, { assets: { directory: './dist-personal' } }, { routes: [] }, { main: 'other.js' }]) {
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
