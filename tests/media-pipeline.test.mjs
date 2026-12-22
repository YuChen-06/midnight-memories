import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { imageMagick } from '../tools/imagemagick.mjs'

function command(args, cwd, bin) {
  return execFileSync('node', ['tools/personal-media.mjs', ...args], {
    cwd,
    env: bin ? { ...process.env, PATH: bin + ':' + process.env.PATH } : process.env,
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

async function fixture(context) {
  const root = await mkdtemp(join(tmpdir(), 'ctm-media-'))
  context.after(() => rm(root, { recursive: true, force: true }))
  const input = join(root, 'input')
  const output = join(root, 'media')
  const draft = join(root, 'draft.ts')
  const pairs = join(root, 'pairs.json')
  await mkdir(input)
  function prepare(extra = [], destination = draft) {
    return command(['prepare', '--input', input, '--motion', '--output', output,
      '--draft', destination, ...extra], process.cwd(), root)
  }
  const still = (name, color = 'red') => {
    const path = join(input, name)
    execFileSync(imageMagick(), ['-size', '40x80', 'xc:' + color, '-set', 'comment', 'synthetic-tag', path])
    return path
  }
  function movie(name, id, color = 'blue') {
    const path = join(input, name)
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `color=c=${color}:s=96x48:d=0.2`,
      '-f', 'lavfi', '-i', 'sine=d=0.2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
      '-movflags', 'use_metadata_tags', '-metadata', 'comment=synthetic-tag', '-metadata', 'location=+00.00+000.00/',
      '-metadata:s:v:0', 'handler_name=synthetic-tag',
      ...(id ? ['-metadata', 'com.apple.quicktime.content.identifier=' + id] : []), path])
    return path
  }
  return { root, input, output, draft, pairs, prepare, still, movie }
}

async function sha(path) {
  return createHash('sha256').update(await readFile(path)).digest('hex')
}

function tracks(path) {
  return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries',
    'format_tags:stream_tags:stream=codec_name', '-of', 'json', path], { encoding: 'utf8' }))
}

test('explicit full hashes pair deduplicated assets, strip metadata and isolate silent Live cache entries', async context => {
  const { root, input, output, draft, pairs, prepare, still, movie } = await fixture(context)
  const image = still('lake.JPG')
  const clip = movie('lake_HEVC.MOV')
  await copyFile(image, join(input, 'copy.jpg'))
  await copyFile(clip, join(input, 'copy.mov'))
  const pair = { still: await sha(image), video: await sha(clip) }
  assert.ok((await readFile(image)).includes('synthetic-tag'))
  assert.match(JSON.stringify(tracks(clip)), /synthetic-tag/)
  const preview = prepare(['--dry-run'])
  assert.match(preview, /1 images, 0 Live pairs, 1 standalone movies/)
  assert.ok(preview.includes(pair.still) && preview.includes(pair.video))
  assert.deepEqual(await readdir(root), ['input'])
  await writeFile(pairs, JSON.stringify([pair]))
  const args = ['--pairs', pairs]
  assert.match(prepare([...args, '--dry-run']), /1 Live pairs, 0 standalone movies/)
  assert.match(prepare(args), /Prepared 1 images/)
  const files = await readdir(output)
  assert.equal(files.length, 4)
  const mp4 = files.find(name => name.endsWith('-live.mp4'))
  const live = tracks(join(output, mp4))
  assert.deepEqual(live.streams.map(track => track.codec_name), ['h264'])
  assert.doesNotMatch(JSON.stringify(live), /synthetic-tag|location|identifier/i)
  for (const file of files) {
    assert.match(file, /^v2-[0-9a-f]{64}-[0-9a-f]{64}-.+\.(webp|mp4)$/)
    assert.ok(!(await readFile(join(output, file))).includes('synthetic-tag'))
  }
  const source = await readFile(draft, 'utf8')
  assert.ok(source.includes('memory-' + pair.still))
  assert.match(source, /type: 'live-photo'/)
  assert.match(source, /photoSrc: image0Image/)
  assert.match(source, /videoSrc: image0Motion/)
  assert.doesNotMatch(source, /date:|photoTime|\.jpe?g|\.mov/i)
  await utimes(image, 10, 10)
  const repeat = join(root, 'repeat.ts')
  prepare(args, repeat)
  assert.equal(await readFile(repeat, 'utf8'), source)
  assert.deepEqual(await readdir(output), files)
  prepare([], join(root, 'standalone.ts'))
  const ordinary = (await readdir(output)).find(name => name.endsWith('-movie.mp4'))
  assert.deepEqual(tracks(join(output, ordinary)).streams.map(track => track.codec_name), ['h264', 'aac'])
  assert.equal(await sha(image), pair.still)
  assert.equal(await sha(clip), pair.video)
})

test('same stems, HEIC, suffixes and ambiguous candidates stay separate with independent movie posters', async context => {
  const { output, draft, prepare, still, movie } = await fixture(context)
  still('lake.HEIC')
  still('tree.png')
  movie('lake.MOV')
  movie('lake_HEVC.mp4', undefined, 'green')
  movie('tree_LivePhoto.MOV', undefined, 'gold')
  assert.match(prepare(), /2 images, 0 Live pairs, 3 standalone movies/)
  const source = await readFile(draft, 'utf8')
  assert.equal(source.match(/type: 'motion-video'/g)?.length, 3)
  assert.equal(source.match(/type: 'image'/g)?.length, 2)
  assert.doesNotMatch(source, /photoSrc|photoTime|live-photo|date:/)
  const files = await readdir(output)
  assert.equal(files.length, 18)
  for (const file of files.filter(name => name.endsWith('-full.webp'))) {
    const dimensions = execFileSync(imageMagick(), [join(output, file), '-format', '%wx%h', 'info:'], { encoding: 'utf8' })
    assert.equal(dimensions, file.includes('-poster-') ? '96x48' : '40x80')
  }
})

test('movie-only input preserves orphan playback without publishing the identifier', async context => {
  const { root, output, draft, prepare, movie } = await fixture(context)
  const id = 'aabbccdd-1111-2222-3333-444455556666'
  movie('orphan_LivePhoto.mov', id)
  assert.match(prepare(), /0 images, 0 Live pairs, 1 standalone movies/)
  const source = await readFile(draft, 'utf8')
  assert.match(source, /type: 'motion-video'/)
  assert.ok(!source.includes(id))
  const files = await readdir(output)
  assert.equal(files.length, 4)
  const path = join(output, files.find(name => name.endsWith('.mp4')))
  assert.doesNotMatch(JSON.stringify(tracks(path)), /identifier|location|synthetic-tag/i)
  await writeFile(path, 'damaged')
  assert.throws(() => prepare([], join(root, 'retry.ts')), /corrupt cached derivative/)
  assert.equal(await readFile(path, 'utf8'), 'damaged')
  assert.deepEqual(await readdir(output), files)
})

test('matching offline identifiers pair across names and directories, conflicting evidence fails before writes', async context => {
  const { root, input, output, draft, pairs, prepare, still, movie } = await fixture(context)
  const id = 'aabbccdd-1111-2222-3333-444455556666'
  // Stand in for the optional Apple MakerNote reader. The QuickTime metadata is real.
  await writeFile(join(root, 'exiftool'), `#!/bin/sh
echo '[{"Apple:ContentIdentifier":"${id.toUpperCase()}"}]'
`, { mode: 0o700 })
  await mkdir(join(input, 'other'))
  const image = still('frame.jpg')
  const clip = movie('other/different.mov', id)
  const other = movie('frame_HEVC.mp4', 'another-id')
  const pair = { still: await sha(image), video: await sha(other) }
  await writeFile(pairs, JSON.stringify([pair]))
  assert.throws(() => prepare(['--pairs', pairs, '--dry-run']), /Conflicting content identifiers/)
  assert.match(prepare(), /1 images, 1 Live pairs, 1 standalone movies/)
  const source = await readFile(draft, 'utf8')
  assert.match(source, new RegExp('image0Motion .*' + await sha(clip) + '.*-live.mp4'))
  assert.match(source, new RegExp('image1Motion .*' + await sha(other) + '.*-movie.mp4'))
  assert.doesNotMatch(source, /aabbccdd|another-id/i)
  for (const file of await readdir(output)) assert.ok(!(await readFile(join(output, file))).includes(id))
  movie('conflict.mov', id, 'yellow')
  assert.throws(() => prepare(['--dry-run']), /Conflicting files share a content identifier/)
})

test('invalid, missing and multiply claimed confirmations fail without writes', async context => {
  const { root, pairs, prepare, still, movie } = await fixture(context)
  const pair = { still: await sha(still('frame.png')), video: await sha(movie('clip.mov')) }
  const second = await sha(still('other.png', 'blue'))
  for (const [entries, reason] of [
    [[{ ...pair, video: pair.video.slice(0, 12) }], /full SHA-256/],
    [[{ ...pair, still: '0'.repeat(64) }], /Orphan pair/],
    [[pair, { ...pair, still: second }], /Conflicting Live Photo pairs/],
  ]) {
    await writeFile(pairs, JSON.stringify(entries))
    assert.throws(() => prepare(['--pairs', pairs]), reason)
  }
  assert.deepEqual((await readdir(root)).sort(), ['input', 'pairs.json'])
})

test('cache refuses symlinks and metadata even when the derivative checksum matches', async context => {
  const { root, output, prepare, still } = await fixture(context)
  still('frame.png')
  prepare()
  const name = (await readdir(output)).find(file => file.endsWith('-thumb.webp'))
  const cached = join(output, name)
  const bytes = await readFile(cached)
  const external = join(root, 'external.webp')
  await writeFile(external, bytes)
  await rm(cached)
  await symlink(external, cached)
  const retry = join(root, 'retry.ts')
  assert.throws(() => prepare([], retry), /Unsafe or corrupt cached derivative/)
  assert.deepEqual(await readFile(external), bytes)
  await rm(cached)
  const tagged = Buffer.concat([bytes, Buffer.from('XMP \x04\x00\x00\x00test')])
  tagged.writeUInt32LE(tagged.length - 8, 4)
  const checksum = createHash('sha256').update(tagged).digest('hex')
  await writeFile(join(output, name.replace(/-[a-f0-9]{64}-still/, '-' + checksum + '-still')), tagged)
  assert.throws(() => prepare([], retry), /Unexpected metadata in WebP/)
  assert.ok(!(await readdir(root)).includes('retry.ts'))
  assert.equal((await readdir(output)).length, 3)
})
