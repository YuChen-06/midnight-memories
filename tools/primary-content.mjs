import { execFileSync } from 'node:child_process'
import { validateMovie, validateWebP } from './derivatives.mjs'
import { createHash } from 'node:crypto'
import { copyFileSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { validatePrimaryContent } from '../src/content/primary.ts'

const mediaPattern = /^[A-Za-z0-9._-]+\.(?:webp|mp4)$/
const limit = 25 * 1024 * 1024

function fail(message) {
  throw new Error(`Invalid Primary content package: ${message}`)
}

function rejectTemplateMarkers(value, path = 'content') {
  if (typeof value === 'string') {
    if (/\{\{[^}]+\}\}/.test(value)) fail(`unresolved template marker in ${path}`)
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => rejectTemplateMarkers(item, `${path}[${index}]`))
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) rejectTemplateMarkers(item, `${path}.${key}`)
  }
}

function filesIn(directory) {
  const root = resolve(directory)
  const info = lstatSync(root, { throwIfNoEntry: false })
  if (!info?.isDirectory() || info.isSymbolicLink()) fail('package directory is not a real directory')
  if (realpathSync(root) !== root || !relative(resolve(import.meta.dirname, '..'), root).startsWith('../')) {
    fail('use a real directory outside the checkout')
  }
  const entries = readdirSync(root, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const path = join(root, entry.name)
    const stat = lstatSync(path)
    if (stat.isFile() && (!stat.size || stat.size > limit)) fail('invalid content size')
    if (entry.isSymbolicLink() || stat.isSymbolicLink()) fail(`symbolic link ${entry.name}`)
    if (entry.name === 'content.json' && stat.isFile()) files.push(path)
    else if (entry.name === 'media' && stat.isDirectory()) {
      for (const media of readdirSync(path, { withFileTypes: true })) {
        const mediaPath = join(path, media.name)
        const mediaStat = lstatSync(mediaPath)
        if (!mediaStat.size || !media.isFile() || mediaStat.isSymbolicLink() || !mediaPattern.test(media.name)) fail(`unsupported media entry ${media.name}`)
        if (mediaStat.size > limit) fail(`${media.name} exceeds the 25 MiB static asset limit`)
        files.push(mediaPath)
      }
    } else fail(`unsupported package entry ${entry.name}`)
  }
  if (!files.some(path => basename(path) === 'content.json')) fail('missing content.json')
  if (!files.some(path => relative(root, path).startsWith('media/'))) fail('missing media')
  return { root, files: files.sort() }
}

function checkNoteGlyphs(memories) {
  const notes = memories.map(m => m.note).join('')
  if (!notes) return
  const charset = execFileSync('fc-query', ['--format=%{charset}', 'src/styles/WenKai.woff2'], { encoding: 'utf8' })
  const ranges = charset.trim().split(/\s+/).map(entry => entry.split('-').map(hex => parseInt(hex, 16)))
  for (const char of new Set(notes)) {
    // Emoji clusters use the platform's color font. Whitespace needs no glyph.
    if (/[\s\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f]/u.test(char)) continue
    const point = char.codePointAt(0)
    if (!ranges.some(([start, end = start]) => point >= start && point <= end)) fail('missing note glyph')
  }
}

export function contentRecord(directory) {
  if (!directory) return null
  const { root, files } = filesIn(directory)
  const content = JSON.parse(readFileSync(join(root, 'content.json'), 'utf8'))
  validatePrimaryContent(content)
  rejectTemplateMarkers(content)
  checkNoteGlyphs(content.manifest.memories)
  const referenced = new Set()
  for (const memory of content.manifest.memories) {
    for (const source of [memory.thumbnail, memory.medium, memory.image, memory.type === 'image' ? undefined : memory.videoSrc,
      memory.type === 'live-photo' ? memory.photoSrc : undefined]) {
      if (source) referenced.add(source.slice('/primary-content/'.length))
    }
  }
  const media = files.filter(path => relative(root, path).startsWith('media/'))
  if (referenced.size !== media.length || media.some(path => !referenced.has(relative(root, path).replaceAll('\\', '/')))) {
    fail('media files and manifest references do not match')
  }
  const hash = createHash('sha256')
  let bytes = 0
  for (const path of files) {
    const data = readFileSync(path)
    if (path.endsWith('.webp')) validateWebP(data)
    if (path.endsWith('.mp4')) {
      const url = '/primary-content/' + relative(root, path)
      const live = content.manifest.memories.some(m => m.type === 'live-photo' && m.videoSrc === url)
      try {
        const probe = execFileSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_entries',
          'format_tags:stream_tags:stream=codec_name,pix_fmt:stream_disposition=attached_pic:chapter=id',
          '-protocol_whitelist', 'file', '-f', 'mov', '-i', path], { stdio: 'pipe', timeout: 15000 })
        const info = JSON.parse(probe)
        validateMovie(info, live ? false : undefined)
        const movie = content.manifest.memories.find(m => m.type === 'motion-video' && m.videoSrc === url)
        if (movie && (movie.hasAudio ?? true) !== info.streams.some(s => s.codec_name === 'aac')) fail('movie audio mismatch')
      } catch { fail('invalid movie, tracks or metadata') }
    }
    bytes += data.length
    hash.update(relative(root, path).replaceAll('\\', '/')).update('\0').update(data)
  }
  return { digest: hash.digest('hex'), files: files.length, bytes }
}

export function stageContent(source, assetsRoot) {
  const { root, files } = filesIn(source)
  const record = contentRecord(source)
  const target = join(resolve(assetsRoot), 'primary-content')
  mkdirSync(resolve(assetsRoot), { recursive: true })
  if (realpathSync(assetsRoot) !== resolve(assetsRoot)) fail('unsafe staging directory')
  mkdirSync(target)
  mkdirSync(join(target, 'media'))
  for (const path of files) {
    const relativePath = relative(root, path).replaceAll('\\', '/')
    const destination = join(target, relativePath)
    if (lstatSync(destination, { throwIfNoEntry: false })) fail(`staging target already exists: ${relativePath}`)
    copyFileSync(path, destination)
  }
  if (contentRecord(target).digest !== record.digest) fail('staged content changed during copy')
  return record
}
