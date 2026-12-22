import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { join, resolve, sep } from 'node:path'

const digest = bytes => createHash('sha256').update(bytes).digest('hex')
function check(valid) {
  if (!valid) throw new Error('Invalid protected audio package')
}
function external(dir) {
  const path = realpathSync(dir)
  check(path === resolve(dir) && !(path + sep).startsWith(realpathSync('.') + sep))
}
function validTitle(title) {
  return typeof title === 'string' && /^[\p{L}\p{N} ,.’'_-]{1,64}$/u.test(title) && title === title.trim()
}

// Preparation is local only. Keep a single audio stream, no tags, images or chapters.
export function prepareTrack(file, title, dir) {
  check(validTitle(title) && lstatSync(file).isFile())
  mkdirSync(dir, { mode: 0o700 })
  external(dir)
  try {
    const run = args => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-i', file,
      '-map', '0:a:0', ...args], { stdio: 'pipe', maxBuffer: 24 * 1024 * 1024 })
    run(['-f', 'null', '-'])
    const output = join(dir, 'score.mp3')
    run(['-map_metadata', '-1', '-map_chapters', '-1', '-c:a', 'copy', '-id3v2_version', '0',
      '-write_id3v1', '0', '-f', 'mp3', '-n', output])
    const bytes = readFileSync(output)
    check(bytes.length > 0)
    chmodSync(output, 0o600)
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ title, sha256: digest(bytes) }), { mode: 0o600, flag: 'wx' })
  } catch { throw new Error('Could not prepare protected audio') }
}

function readTrack(dir) {
  external(dir)
  for (const file of ['manifest.json', 'score.mp3']) check(lstatSync(join(dir, file)).isFile())
  const { title, sha256 } = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
  const bytes = readFileSync(join(dir, 'score.mp3'))
  check(validTitle(title) && bytes.length > 0 && bytes.length <= 24 * 1024 * 1024 && sha256 === digest(bytes))
  const metadata = JSON.stringify({ title })
  return { bytes, title, record: { audio: sha256, metadata: digest(metadata) } }
}

function playlist(dir) {
  const first = readTrack(dir)
  const nextDir = join(dir, 'next')
  const next = lstatSync(nextDir, { throwIfNoEntry: false }) ? readTrack(nextDir) : undefined
  const metadata = JSON.stringify({ title: first.title, nextTitle: next?.title })
  const files = new Map([['score.mp3', first.bytes], ['score.json', metadata]])
  if (next) files.set('score-2.mp3', next.bytes)
  return { files, record: next ? { ...first.record, next: next.record } : first.record }
}

export function trackRecord(dir) {
  return dir ? playlist(dir).record : undefined
}

export function stageTrack(dir, destination, expected) {
  const { files, record } = playlist(dir)
  check(isDeepStrictEqual(expected, record))
  mkdirSync(destination, { recursive: true, mode: 0o700 })
  external(destination)
  for (const [name, data] of files) {
    const path = join(destination, name)
    writeFileSync(path, data, { mode: 0o600, flag: 'wx' })
    check(digest(readFileSync(path)) === digest(data))
  }
}
