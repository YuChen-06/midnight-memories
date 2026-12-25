import assert from 'node:assert/strict'
import { copyFile, symlink, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { contentRecord, stageContent } from '../tools/primary-content.mjs'
import { loadPrimaryContent } from '../src/content/primary.ts'

const content = {
  version: 1,
  manifest: {
    groups: [{ id: 'sample', title: 'Sample', icon: 'snow' }],
    memories: [{ id: 'sample-photo', groupId: 'sample', title: 'Sample', note: '',
      thumbnail: '/primary-content/media/sample-thumb.webp', image: '/primary-content/media/sample.webp',
      featured: true, type: 'image' }],
  },
  letter: { enabled: true, title: '一封信', greeting: '', body: '正文', invitationDate: '', invitationLocation: '', signature: '' },
}

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'ctm-primary-content-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, 'media'))
  await writeFile(join(root, 'content.json'), JSON.stringify(content))
  await copyFile('public/demo/01-sm.webp', join(root, 'media/sample-thumb.webp'))
  await copyFile('public/demo/01.webp', join(root, 'media/sample.webp'))
  return root
}

test('Primary content is versioned, closed to extra files and stages byte-identically', async t => {
  const root = await fixture(t)
  const record = contentRecord(root)
  const target = join(root, 'assets')
  const staged = stageContent(root, target)
  assert.deepEqual(staged, record)
  assert.equal(contentRecord(join(target, 'primary-content')).digest, record.digest)
})

test('Primary content rejects a path that could escape its protected media directory', async t => {
  const root = await fixture(t)
  const invalid = { ...content, manifest: { ...content.manifest, memories: [{
    ...content.manifest.memories[0], image: '/private/original.webp',
  }] } }
  await writeFile(join(root, 'content.json'), JSON.stringify(invalid))
  assert.throws(() => contentRecord(root), /invalid media path/)
})

test('Primary content fails closed if configured but missing or malformed', async t => {
  const original = globalThis.fetch
  t.after(() => { globalThis.fetch = original })
  globalThis.fetch = async () => new Response(null, { status: 404 })
  await assert.rejects(loadPrimaryContent(new AbortController().signal), /unavailable/)
  globalThis.fetch = async () => Response.json({ version: 1 })
  await assert.rejects(loadPrimaryContent(new AbortController().signal), /Incomplete Primary content package/)
})

test('Primary release input rejects unresolved author placeholders', async t => {
  const root = await fixture(t)
  await writeFile(join(root, 'content.json'), JSON.stringify({
    ...content,
    letter: { ...content.letter, greeting: '给 {{PERSON}}' },
  }))
  assert.throws(() => contentRecord(root), /unresolved template marker/)
})

test('rejects disguised media, duplicate covers, unreferenced files and symlink staging', async t => {
  const root = await fixture(t)
  const duplicate = { ...content.manifest.memories[0], id: 'extra' }
  await writeFile(join(root, 'content.json'), JSON.stringify({ ...content, manifest: {
    ...content.manifest, memories: [...content.manifest.memories, duplicate],
  } }))
  assert.throws(() => contentRecord(root), /one cover/)
  await writeFile(join(root, 'content.json'), JSON.stringify(content))
  await writeFile(join(root, 'media/unused.webp'), 'unused')
  assert.throws(() => contentRecord(root), /references do not match/)
  await rm(join(root, 'media/unused.webp'))
  await writeFile(join(root, 'media/sample.webp'), 'fake')
  assert.throws(() => contentRecord(root), /WebP/)
  const safe = await fixture(t)
  await symlink(root, join(safe, 'alias'))
  assert.throws(() => contentRecord(safe), /symbolic link/)
  await rm(join(safe, 'alias'))
  await symlink(safe, join(root, 'assets-link'))
  assert.throws(() => stageContent(safe, join(root, 'assets-link')), /unsafe staging/)
})

test('approved reader uses only that album, escapes text and omits empty notes and unknown dates', async () => {
  const { reader } = await import('../tools/reader.ts')
  const html = reader({ ...content, letter: { ...content.letter, body: 'First <script>\nSecond' } })
  assert.match(html, /First &lt;script&gt;\nSecond/)
  assert.match(html, /\/reader-session\.js/)
  assert.ok(!html.includes('<h2>' + content.letter.title + '</h2>'))
  assert.match(html, /primary-content\/media\/sample.webp/)
  assert.doesNotMatch(html, /<time>|<p><\/p>|\/demo\//)
  assert.doesNotMatch(reader(), /primary-content|reader-session|First &lt;/)
})

test('group hints are optional, bounded and escaped separately from the title', async t => {
  const { reader } = await import('../tools/reader.ts')
  const { iconPath } = await import('../src/content/icons.ts')
  const root = await fixture(t)
  const album = structuredClone(content)
  const group = album.manifest.groups[0]
  group.hoverLabel = '<Snow>~'
  group.icon = 'microphone'
  const save = () => writeFile(join(root, 'content.json'), JSON.stringify(album))
  await save()
  const first = contentRecord(root)
  await save()
  assert.deepEqual(contentRecord(root), first)
  assert.match(reader(album), /Sample <small>&lt;Snow&gt;~<\/small>/)
  for (const hint of ['', ' ', 5, 'x'.repeat(33)]) {
    group.hoverLabel = hint
    await save()
    assert.throws(() => contentRecord(root), /Invalid group hint/)
  }
  delete group.hoverLabel
  group.icon = 'not-registered'
  await save()
  assert.throws(() => contentRecord(root), /unknown group/)
  assert.equal(iconPath(group.icon), iconPath('snow'))
  assert.equal(new Set(['paw', 'rabbit', 'burger', 'camera', 'microphone'].map(iconPath)).size, 5)
})

test('a refused album response triggers session teardown before fallback', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }))
  const lock = t.mock.fn()
  await assert.rejects(loadPrimaryContent(new AbortController().signal, lock), /unavailable/)
  assert.equal(lock.mock.callCount(), 1)
})

test('check the bundled note font without stripping emoji or logging private text', async t => {
  const root = await fixture(t)
  const album = structuredClone(content)
  const note = async value => {
    album.manifest.memories[0].note = value
    await writeFile(join(root, 'content.json'), JSON.stringify(album))
  }
  await note('白雪 31…~ 👋🏽')
  assert.doesNotThrow(() => contentRecord(root))
  await note('\u{10ffff}')
  assert.throws(() => contentRecord(root), /missing note glyph/)
})
