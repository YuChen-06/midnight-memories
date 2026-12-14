import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build, createServer, resolveConfig } from 'vite'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { CatmullRomCurve3, Vector3 } from 'three'
import { createOrnaments } from '../src/scene/ornaments/ornaments.ts'
import demo from '../src/content/demo.ts'
import { readDevContent } from '../vite.config.ts'

test('development-only content selection reads only the allowed setting', async () => {
  const root = await mkdtemp(join(tmpdir(), 'memory-env-'))
  await writeFile(join(root, '.env.local'), 'OTHER_SETTING=ignored\nCTM_CONTENT=sample\n')
  try {
    assert.equal(readDevContent(root, 'development', 'serve', false), 'sample')
    assert.equal(readDevContent(root, 'demo', 'serve', false), undefined)
    assert.equal(readDevContent(root, 'development', 'serve', true), undefined)
    assert.equal(readDevContent(root, 'development', 'build', false), undefined)
    await writeFile(join(root, '.env.local'), 'CTM_CONTENT=personal\n')
    assert.equal(readDevContent(root, 'development', 'serve', false), 'personal')
    await writeFile(join(root, '.env.local'), 'CTM_CONTENT=private\n')
    assert.throws(() => readDevContent(root, 'development', 'serve', false), /must be personal or sample/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('demo dev server blocks private raw files, images and personal outputs', async context => {
  const root = await mkdtemp(join(tmpdir(), 'memory-dev-'))
  context.after(() => rm(root, { recursive: true, force: true }))
  const files = ['private/config.ts', 'private/lake.webp', 'dist-personal/index.html']
  for (const path of files) {
    await mkdir(join(root, path.split('/')[0]), { recursive: true })
    await writeFile(join(root, path), 'test fixture')
  }
  const server = await createServer({
    root, configFile: resolve('vite.config.ts'), mode: 'demo', logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0 }, optimizeDeps: { noDiscovery: true },
  })
  context.after(() => server.close())
  await server.listen()
  for (const path of [...files, 'private/config.ts?raw']) {
    const response = await fetch(server.resolvedUrls.local[0] + path)
    assert.ok(response.status >= 400, path)
    assert.ok(!(await response.text()).includes('test fixture'))
  }
})

test('sample and public builds keep their module graphs and media separate', async () => {
  for (const mode of ['demo', 'pages', 'sample']) {
    const { output } = await build({ mode, logLevel: 'silent', build: { write: false } })
    const modules = output.flatMap(chunk => chunk.moduleIds ?? []).join('\n')
    const entry = output.find(file => file.type === 'chunk' && file.isEntry)
    assert.doesNotMatch(modules, /\/private\//)
    assert.equal(modules.includes('/private.example/'), mode === 'sample')
    assert.equal(modules.includes('/SoftAccessGate.ts'), mode === 'sample')
    assert.equal(modules.includes('/src/content/demo.ts'), mode !== 'sample')
    assert.equal(entry.moduleIds.some(id => id.endsWith('/src/app/App.ts')), mode !== 'sample')
    assert.equal(entry.dynamicImports.some(file => file.includes('/App-')), mode === 'sample')
    assert.equal(entry.dynamicImports.some(file => file.includes('/manifest-')), mode === 'sample')
    assert.equal(output.some(file => file.fileName.startsWith('versioned/')), mode === 'sample')
  }
})

test('only personal selects private content and a separate output directory', async () => {
  for (const mode of ['demo', 'pages', 'sample', 'personal']) {
    const config = await resolveConfig({ mode }, 'build')
    const source = config.resolve.alias.find(alias => alias.find === '#memories').replacement
    assert.equal(config.base, mode === 'sample' || mode === 'personal' ? '/' : './')
    assert.equal(config.build.outDir, mode === 'personal' ? 'dist-personal' : mode === 'sample' ? 'dist-sample' : 'dist')
    assert.equal(source, mode === 'personal' ? '/private/manifest.ts' : mode === 'sample' ? '/private.example/manifest.ts' : '/src/content/demo.ts')
    assert.equal(config.envDir, false)
  }
})

test('public builds write identical headers', async () => {
  const directories = await Promise.all(['demo', 'pages'].map(() => mkdtemp(join(tmpdir(), 'memory-headers-'))))
  try {
    for (const [index, mode] of ['demo', 'pages'].entries()) {
      await build({ mode, logLevel: 'silent', build: { outDir: directories[index] } })
      const notices = await readFile(join(directories[index], 'font-licenses.txt'), 'utf8')
      for (const name of ['Cormorant', 'DM Sans', 'Caveat']) assert.ok(notices.includes(name))
    }
    assert.equal(await readFile(join(directories[0], '_headers'), 'utf8'), await readFile(join(directories[1], '_headers'), 'utf8'))
  } finally {
    await Promise.all(directories.map(directory => rm(directory, { recursive: true, force: true })))
  }
})

test('Pages bundles both thumbnail and viewer URLs with relative paths', async () => {
  const [{ output }] = await build({
    mode: 'pages',
    logLevel: 'silent',
    build: { write: false, lib: { entry: 'src/content/demo.ts', formats: ['es'] } },
  })
  const { default: pages } = await import(`data:text/javascript,${encodeURIComponent(output[0].code)}`)
  for (const [index, memory] of demo.memories.entries()) {
    for (const field of ['image', 'thumbnail']) {
      assert.equal(pages.memories[index][field], `.${memory[field]}`)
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
