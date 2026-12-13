import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build, resolveConfig } from 'vite'
import { CatmullRomCurve3, Vector3 } from 'three'
import { createOrnaments } from '../src/scene/ornaments/ornaments.ts'
import demo from '../src/content/demo.ts'

test('only personal selects private content and a separate output directory', async () => {
  for (const mode of ['demo', 'pages', 'personal']) {
    const config = await resolveConfig({ mode }, 'build')
    const source = config.resolve.alias.find(alias => alias.find === '#memories').replacement
    assert.equal(config.base, mode === 'pages' ? '/midnight-memories/' : '/')
    assert.equal(config.build.outDir, mode === 'personal' ? 'dist-personal' : 'dist')
    assert.equal(source, mode === 'personal' ? '/private/manifest.ts' : '/src/content/demo.ts')
    if (mode !== 'personal') assert.equal(config.envDir, false)
  }
})

test('Pages bundles both thumbnail and viewer URLs under the repository base', async () => {
  const [{ output }] = await build({
    mode: 'pages',
    logLevel: 'silent',
    build: { write: false, lib: { entry: 'src/content/demo.ts', formats: ['es'] } },
  })
  const { default: pages } = await import(`data:text/javascript,${encodeURIComponent(output[0].code)}`)
  for (const [index, memory] of demo.memories.entries()) {
    for (const field of ['image', 'thumbnail']) {
      assert.equal(pages.memories[index][field], `/midnight-memories${memory[field]}`)
    }
  }
})

function fixture(context) {
  const requests = []
  globalThis.Image = class {
    constructor() { requests.push(this) }
    removeAttribute(name) { delete this[name] }
  }
  context.after(() => { delete globalThis.Image })
  const [featured, , other] = demo.memories
  const path = new CatmullRomCurve3([new Vector3(), new Vector3(1, 1, 1)])
  const ornaments = createOrnaments({ groups: [], memories: [featured, other] }, path)
  const material = memory => ornaments.photo(memory).children[0].material
  assert.deepEqual(requests.map(image => image.src), [featured.thumbnail])
  return { ornaments, requests, featured, other, material }
}

test('loads each URL once, releases page textures and retains featured until teardown', context => {
  const { ornaments, requests, featured, other, material } = fixture(context)
  const first = material(featured)
  const second = material(other)
  assert.equal(material({ ...other }), second)
  assert.deepEqual(requests.map(image => image.src), [featured.thumbnail, other.thumbnail])
  for (const image of requests) {
    assert.equal(image.crossOrigin, 'anonymous')
    image.onload(new Event('load'))
  }
  const disposed = []
  for (const resource of [first, first.map, second, second.map]) {
    resource.addEventListener('dispose', () => disposed.push(resource))
  }
  ornaments.release()
  assert.deepEqual(disposed, [second.map, second])
  assert.equal(material(featured), first)
  assert.equal(requests.length, 2)
  ornaments.dispose()
  ornaments.dispose()
  assert.deepEqual(disposed, [second.map, second, first.map, first])
})

test('failed thumbnails retry and abandoned loads cannot update replacement cards', context => {
  const { ornaments, requests, featured, other, material } = fixture(context)
  const first = material(featured)
  requests[0].onerror(new Event('error'))
  assert.equal(first.map, null)
  assert.equal(material(featured), first)
  requests[1].onload(new Event('load'))
  assert.equal(first.map.image, requests[1])
  const previous = material(other)
  const late = requests[2].onload
  ornaments.release()
  assert.equal(requests[2].src, undefined)
  const replacement = material(other)
  late(new Event('load'))
  assert.equal(previous.map, null)
  assert.equal(replacement.map, null)
  ornaments.dispose()
  assert.equal(requests[3].src, undefined)
})
