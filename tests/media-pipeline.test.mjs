import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { imageMagick } from '../tools/imagemagick.mjs'

function command(args, cwd) {
  return execFileSync('node', ['tools/personal-media.mjs', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

test('personal media preparation keeps proportions and creates a non-destructive draft', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'ctm-media-'))
  context.after(() => rm(directory, { recursive: true, force: true }))
  const input = join(directory, 'input')
  const output = join(directory, 'media')
  const draft = join(directory, 'manifest.draft.ts')
  await mkdir(input)
  const magick = imageMagick()
  execFileSync(magick, ['-size', '1920x960', 'xc:#9bc9d8', join(input, 'lake.png')], { cwd: directory })
  execFileSync(magick, ['-size', '960x1920', 'xc:#d8b87a', join(input, 'portrait.png')], { cwd: directory })
  const result = command(['prepare', '--input', input, '--output', output, '--draft', draft], process.cwd())
  assert.match(result, /Prepared 2 images/)
  const names = execFileSync('find', [output, '-type', 'f', '-printf', '%f\n'], { encoding: 'utf8' }).trim().split('\n')
  assert.equal(names.length, 6)
  const dimensions = suffix => names.filter(name => name.endsWith(suffix))
    .map(name => execFileSync(magick, [join(output, name), '-format', '%wx%h', 'info:'], { encoding: 'utf8' }))
  assert.deepEqual(dimensions('-thumb.webp').sort(), ['160x320', '320x160'])
  assert.deepEqual(dimensions('-medium.webp').sort(), ['480x960', '960x480'])
  assert.match(await readFile(draft, 'utf8'), /satisfies Manifest/)
  assert.throws(() => command(['prepare', '--input', input, '--output', output, '--draft', draft], process.cwd()), /Draft already exists/)
})

test('personal media preparation rejects symbolic links', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'ctm-media-link-'))
  context.after(() => rm(directory, { recursive: true, force: true }))
  const input = join(directory, 'input')
  await mkdir(input)
  await symlink('/tmp', join(input, 'linked'))
  assert.throws(() => command(['prepare', '--input', input, '--output', join(directory, 'media')], process.cwd()), /Symbolic links/)
})

test('personal media preparation deduplicates images and optionally copies paired motion', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'ctm-media-motion-'))
  context.after(() => rm(directory, { recursive: true, force: true }))
  const input = join(directory, 'input')
  const output = join(directory, 'media')
  const draft = join(directory, 'manifest.draft.ts')
  await mkdir(input)
  const magick = imageMagick()
  execFileSync(magick, ['-size', '640x360', 'xc:#9bc9d8', '-set', 'comment', 'test metadata', join(input, 'lake.JPG')], { cwd: directory })
  const original = await readFile(join(input, 'lake.JPG'))
  await writeFile(join(input, 'copy.jpg'), original)
  await writeFile(join(input, 'lake.MOV'), 'synthetic motion')
  await writeFile(join(input, 'lake.mp4'), 'alternate video')
  const result = command(['prepare', '--input', input, '--motion', '--output', output, '--draft', draft], process.cwd())
  assert.match(result, /Prepared 1 images/)
  const files = await readdir(output)
  assert.equal(files.filter(file => file.endsWith('.webp')).length, 3)
  assert.equal(files.filter(file => file.endsWith('.mov')).length, 1)
  assert.equal(files.filter(file => file.endsWith('.mp4')).length, 0)
  assert.deepEqual(await readFile(join(output, files.find(file => file.endsWith('.jpg')))), original)
  assert.equal(await readFile(join(output, files.find(file => file.endsWith('.mov'))), 'utf8'), 'synthetic motion')
  assert.match(await readFile(draft, 'utf8'), /type: 'live-photo'/)
  assert.match(await readFile(draft, 'utf8'), /photoSrc: image0Original/)
  assert.match(await readFile(draft, 'utf8'), /videoSrc:/)
})

test('ordinary MP4 and non-JPEG MOV pairs produce motion-video drafts without original stills', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'ctm-media-video-'))
  context.after(() => rm(directory, { recursive: true, force: true }))
  const input = join(directory, 'input')
  const output = join(directory, 'media')
  const draft = join(directory, 'manifest.draft.ts')
  await mkdir(input)
  const magick = imageMagick()
  execFileSync(magick, ['-size', '64x32', 'xc:blue', join(input, 'lake.jpg')])
  execFileSync(magick, ['-size', '64x32', 'xc:gold', join(input, 'tree.png')])
  await writeFile(join(input, 'lake.mp4'), 'synthetic motion')
  await writeFile(join(input, 'tree.mov'), 'synthetic motion')
  command(['prepare', '--input', input, '--motion', '--output', output, '--draft', draft], process.cwd())
  const source = await readFile(draft, 'utf8')
  assert.equal(source.match(/type: 'motion-video'/g)?.length, 2)
  assert.doesNotMatch(source, /photoSrc|photoTime|live-photo/)
  assert.equal((await readdir(output)).length, 8)
})
