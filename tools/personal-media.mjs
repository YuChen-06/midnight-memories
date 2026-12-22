import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { parseArgs, promisify } from 'node:util'
import {
  access,
  link,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { validateMovie, validateWebP } from './derivatives.mjs'
import { imageMagick } from './imagemagick.mjs'

const run = promisify(execFile)
const imageExtensions = new Set(['.avif', '.heic', '.heif', '.jpeg', '.jpg', '.png', '.webp'])
const motionExtensions = new Set(['.mov', '.mp4'])
const mediaExtensions = new Set([...imageExtensions, ...motionExtensions])
const sha256 = /^[a-f0-9]{64}$/
const liveMarker = /(?:_hevc|_livephoto)$/i

function usage() {
  console.error('Usage: npm run personal:media -- prepare --input <directory> [--motion [--pairs <file.json>]] [--dry-run] [--output <directory>] [--draft <file>]')
  console.error('       npm run personal:media -- check')
  process.exitCode = 2
}

async function exists(path) {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

async function walk(directory, root = directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const path = join(directory, entry.name)
    const info = await lstat(path)
    if (info.isSymbolicLink()) throw new Error(`Symbolic links are not allowed: ${relative(root, path)}`)
    if (info.isDirectory()) files.push(...await walk(path, root))
    else if (info.isFile() && mediaExtensions.has(extname(entry.name).toLowerCase())) files.push(path)
  }
  return files
}

async function digest(path) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

async function allFiles(directory) {
  const files = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await allFiles(path))
    else if (entry.isFile()) files.push(path)
    else if (entry.isSymbolicLink()) throw new Error(`Symbolic links are not allowed: ${relative(directory, path)}`)
  }
  return files
}

async function contentDigest(directory) {
  const lines = []
  for (const path of (await allFiles(directory)).sort()) {
    const hash = await digest(path)
    lines.push(`${hash}  ./${relative(directory, path).replaceAll('\\', '/')}`)
  }
  return createHash('sha256').update(`${lines.join('\n')}\n`).digest('hex')
}

const localMovie = ['-protocol_whitelist', 'file', '-f', 'mov', '-i']

async function probe(path) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-of', 'json', '-show_entries',
    'format_tags:stream_tags:stream=codec_type,codec_name,pix_fmt:stream_disposition=attached_pic:chapter=id',
    ...localMovie, path])
  return JSON.parse(stdout)
}

function identifier(values) {
  const ids = new Set(values.filter(value => typeof value === 'string' && value.trim())
    .map(value => value.trim().toLowerCase()))
  if (ids.size > 1) throw new Error('Conflicting content identifiers on one file')
  return ids.values().next().value
}

async function readIdentifiers(stills, movies) {
  for (const movie of movies) {
    const { format, streams } = await probe(movie.path)
    if (!streams.some(stream => stream.codec_type === 'video' && !stream.disposition.attached_pic)) {
      throw new Error('Movie has no video track')
    }
    movie.identifier = identifier([format, ...streams].map(item => item.tags?.['com.apple.quicktime.content.identifier']))
    movie.audio = streams.some(stream => stream.codec_type === 'audio')
  }
  for (const still of stills) {
    try {
      // Disable user configuration and request only the pairing tag.
      const { stdout } = await run('exiftool', ['-config', '', '-j', '-G1', '-ContentIdentifier', still.path])
      const [tags] = JSON.parse(stdout)
      still.identifier = identifier(Object.entries(tags)
        .filter(([key]) => key.endsWith(':ContentIdentifier')).map(([, value]) => value))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      console.warn('ExifTool unavailable. Still identifiers cannot be read. Use --pairs to confirm Live Photos.')
      break
    }
  }
}

function pairMedia(stills, movies, confirmations) {
  const byId = new Map()
  for (const asset of [...stills.values(), ...movies.values()]) {
    if (!asset.identifier) continue
    const group = byId.get(asset.identifier) ?? {}
    if (group[asset.kind]) throw new Error('Conflicting files share a content identifier')
    group[asset.kind] = asset
    byId.set(asset.identifier, group)
  }
  const pairs = new Map()
  const used = new Set()
  function pair(still, video) {
    if (pairs.has(still) || used.has(video)) throw new Error('Conflicting Live Photo pairs')
    pairs.set(still, video)
    used.add(video)
  }
  if (!Array.isArray(confirmations)) throw new Error('--pairs must contain an array')
  for (const entry of confirmations) {
    if (typeof entry?.still !== 'string' || typeof entry.video !== 'string' ||
        !sha256.test(entry.still) || !sha256.test(entry.video)) {
      throw new Error('Each pair needs full SHA-256 still and video hashes')
    }
    const still = stills.get(entry.still)
    const video = movies.get(entry.video)
    if (!still || !video) throw new Error('Orphan pair references missing media')
    if (still.identifier && video.identifier && still.identifier !== video.identifier) {
      throw new Error('Conflicting content identifiers in confirmed pair')
    }
    pair(still, video)
  }
  for (const { still, video } of byId.values()) {
    if (still && video && pairs.get(still) !== video) pair(still, video)
  }
  return { pairs, used }
}

function stem(path) {
  return basename(path, extname(path))
}

async function planMedia(input, includeMotion, pairsPath, dryRun) {
  const stills = new Map()
  const movies = new Map()
  const candidates = new Map()
  for (const path of await walk(input)) {
    const movie = motionExtensions.has(extname(path).toLowerCase())
    if (movie && !includeMotion) continue
    const hash = await digest(path)
    const collection = movie ? movies : stills
    const kind = movie ? 'video' : 'still'
    const asset = collection.get(hash) ?? { path, hash, kind }
    collection.set(hash, asset)
    if (dryRun) console.log(kind, hash, JSON.stringify(relative(input, path)))
    if (!includeMotion) continue
    // Keep aliases for review, even when a duplicate was found under another name.
    const key = dirname(path) + '\0' + stem(path).replace(liveMarker, '').toLowerCase()
    const group = candidates.get(key) ?? { still: new Set(), video: new Set() }
    group[kind].add(asset)
    candidates.set(key, group)
    if (liveMarker.test(stem(path))) asset.marked = true
  }
  if (!stills.size && !movies.size) throw new Error('No supported images found. Use --motion to include movies.')
  if (movies.size) await readIdentifiers(stills.values(), movies.values())
  if (pairsPath && !(await lstat(pairsPath)).isFile()) throw new Error('--pairs requires a regular file')
  const confirmations = pairsPath ? JSON.parse(await readFile(pairsPath, 'utf8')) : []
  const { pairs, used } = pairMedia(stills, movies, confirmations)
  for (const group of candidates.values()) {
    const stills = [...group.still].filter(still => !pairs.has(still))
    const videos = [...group.video].filter(video => !used.has(video))
    if (stills.length && videos.length) {
      const label = stills.length + videos.length > 2 ? 'Conflicting candidates' : 'Unconfirmed candidate'
      console.warn(label + ' kept separate:', ...[...stills, ...videos].map(asset => asset.hash))
    }
  }
  const items = []
  for (const still of stills.values()) {
    const video = pairs.get(still)
    if (!video && (still.identifier || still.marked)) console.warn('Orphan still kept as image:', still.hash)
    items.push({ source: still, video, live: !!video })
  }
  for (const video of movies.values()) {
    if (used.has(video)) continue
    if (video.identifier || video.marked) console.warn('Orphan movie kept as standalone:', video.hash)
    items.push({ source: video, video, live: false })
  }
  if (dryRun) {
    for (const [still, video] of pairs) console.log('Live pair:', still.hash, video.hash)
  }
  const summary = `${stills.size} images, ${pairs.size} Live pairs, ${movies.size - pairs.size} standalone movies`
  return { items, summary }
}

// Both hashes are full length. Bump the recipe on any change to the conversion settings.
async function derivative(cache, hash, variant, create, validate) {
  const key = `v2-${hash}-`
  const suffix = '-' + variant
  const cached = cache.index.get(key + variant)
  if (cached) {
    const { name, checksum } = cached
    const path = join(cache.output, name)
    if (!(await lstat(path)).isFile() || await digest(path) !== checksum) {
      throw new Error('Unsafe or corrupt cached derivative')
    }
    await validate(path)
    return name
  }
  const path = join(cache.stage, variant)
  await create(path)
  await validate(path)
  const checksum = await digest(path)
  const name = key + checksum + suffix
  await link(path, join(cache.output, name))
  await rm(path)
  return name
}

async function render(item, cache, command) {
  const { source, video, live } = item
  const files = {}
  if (video) {
    const audio = !live && video.audio
    files.motion = await derivative(cache, video.hash, live ? 'live.mp4' : 'movie.mp4', target => {
      const args = ['-nostdin', '-v', 'error', ...localMovie, video.path, '-map', '0:V:0']
      if (audio) args.push('-map', '0:a:0', '-c:a', 'aac', '-b:a', '128k')
      else args.push('-an')
      args.push('-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart', '-map_metadata', '-1', '-map_metadata:s', '-1', '-map_chapters', '-1', target)
      return run('ffmpeg', args)
    }, async path => validateMovie(await probe(path), audio))
  }
  let image = source.path
  const poster = source === video
  for (const [key, label, size, quality] of [
    ['thumbnail', 'thumb', 320, 82], ['medium', 'medium', 960, 86], ['image', 'full', 2400, 90],
  ]) {
    const variant = (poster ? 'poster-' : 'still-') + label + '.webp'
    files[key] = await derivative(cache, source.hash, variant, async target => {
      if (poster && image === source.path) {
        image = join(cache.stage, source.hash + '.png')
        await run('ffmpeg', ['-nostdin', '-v', 'error', ...localMovie, join(cache.output, files.motion),
          '-map', '0:V:0', '-frames:v', '1', '-map_metadata', '-1', image])
      }
      await run(command, [image + '[0]', '-auto-orient', '-strip', '-resize', size + 'x' + size + '>',
        '-quality', String(quality), target])
    }, async path => validateWebP(await readFile(path)))
  }
  if (poster && image !== source.path) await rm(image)
  return { id: 'memory-' + source.hash, title: stem(source.path).trim() || 'Memory', live, files }
}

function importName(index) {
  return `image${index}`
}

function draftText(items, draftPath, output) {
  const importRoot = relative(dirname(draftPath), output).replaceAll('\\', '/')
  const manifestImport = relative(dirname(draftPath), resolve('src/content/manifest')).replaceAll('\\', '/')
  const manifestSpecifier = manifestImport.startsWith('.') ? manifestImport : `./${manifestImport}`
  const imports = items.flatMap((item, index) => [
    `import ${importName(index)}Thumbnail from './${importRoot}/${item.files.thumbnail}'`,
    `import ${importName(index)}Medium from './${importRoot}/${item.files.medium}'`,
    `import ${importName(index)}Image from './${importRoot}/${item.files.image}'`,
    ...(item.files.motion ? [`import ${importName(index)}Motion from './${importRoot}/${item.files.motion}'`] : []),
  ])
  const memories = items.map((item, index) => `    {
      id: '${item.id}',
      groupId: 'imported',
      title: ${JSON.stringify(item.title)},
      note: '',
      thumbnail: ${importName(index)}Thumbnail,
      medium: ${importName(index)}Medium,
      image: ${importName(index)}Image,
      featured: false,
      type: '${item.live ? 'live-photo' : item.files.motion ? 'motion-video' : 'image'}',${item.live ? `
      photoSrc: ${importName(index)}Image,` : ''}${item.files.motion ? `
      videoSrc: ${importName(index)}Motion,` : ''}
    },`).join('\n')
  return `import type { Manifest } from '${manifestSpecifier}'\n\n${imports.join('\n')}\n\nexport default {\n  groups: [{ id: 'imported', title: 'Imported memories', icon: 'snow' }],\n  memories: [\n${memories}\n  ],\n} satisfies Manifest\n`
}

const derivativeName = /^(v2-[a-f0-9]{64}-)([a-f0-9]{64})-(.+)$/

async function cacheIndex(output) {
  const index = new Map()
  for (const name of await readdir(output)) {
    const match = derivativeName.exec(name)
    if (!match) continue
    const [, prefix, checksum, variant] = match
    const key = prefix + variant
    if (index.has(key)) throw new Error('Conflicting cached derivatives')
    index.set(key, { name, checksum })
  }
  return index
}

async function prepare(args) {
  const { values } = parseArgs({ args, options: {
    input: { type: 'string' }, motion: { type: 'boolean' }, pairs: { type: 'string' },
    'dry-run': { type: 'boolean' }, output: { type: 'string', default: 'private/media' },
    draft: { type: 'string', default: 'private/manifest.draft.ts' },
  } })
  if (!values.input) throw new Error('Input directory is required')
  const input = resolve(values.input)
  const output = resolve(values.output)
  const draft = resolve(values.draft)
  if (!(await lstat(input)).isDirectory()) throw new Error('Input must be a directory')
  if (values.pairs !== undefined && (!values.motion || !values.pairs)) throw new Error('--pairs requires --motion and a JSON file')
  if ([output, draft].some(path => path === input || path.startsWith(input + sep))) {
    throw new Error('Keep output and draft outside the input directory')
  }
  const dryRun = values['dry-run']
  if (!dryRun && await exists(draft)) throw new Error('Draft already exists')
  const plan = await planMedia(input, values.motion, values.pairs, dryRun)
  if (dryRun) {
    console.log('Would prepare', plan.summary)
    return
  }
  const command = imageMagick()
  await mkdir(output, { recursive: true })
  if (!(await lstat(output)).isDirectory()) throw new Error('Unsafe output directory')
  const index = await cacheIndex(output)
  const stage = await mkdtemp(join(output, '.prepare-'))
  try {
    const items = []
    for (const item of plan.items) items.push(await render(item, { index, stage, output }, command))
    await mkdir(dirname(draft), { recursive: true })
    await writeFile(draft, draftText(items, draft, output), { flag: 'wx' })
    console.log('Prepared', plan.summary)
  } finally {
    await rm(stage, { force: true, recursive: true })
  }
  console.log(`Media output: ${output}`)
  console.log(`Manifest draft: ${draft}`)
}

async function check() {
  const root = resolve('private')
  for (const path of ['private', 'private/config.ts', 'private/manifest.ts']) {
    if (!(await exists(path))) throw new Error(`Missing ${path}`)
  }
  const entries = await walk(root, root)
  const privateFiles = await readdir(root, { withFileTypes: true })
  for (const entry of privateFiles) {
    const info = await lstat(join(root, entry.name))
    if (info.isSymbolicLink()) throw new Error(`Private symlink is not allowed: ${entry.name}`)
  }
  for (const file of entries) {
    const suffix = extname(file).toLowerCase()
    if (!mediaExtensions.has(suffix)) continue
    if (!(await stat(file)).size) throw new Error(`Empty private image: ${relative(process.cwd(), file)}`)
  }
  const config = await readFile('private/config.ts', 'utf8')
  if (!/privateBuild\s*:\s*true/.test(config)) throw new Error('privateBuild must remain true')
  if (/\bhttp:\/\//i.test(config)) throw new Error('Personal configuration must not use HTTP URLs')
  const manifest = await readFile('private/manifest.ts', 'utf8')
  if (/\bhttp:\/\//i.test(manifest)) throw new Error('Personal manifest must not use HTTP URLs')
  for (const match of manifest.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
    if (!mediaExtensions.has(extname(match[1]).toLowerCase())) continue
    const source = resolve('private', match[1])
    const info = await lstat(source).catch(() => undefined)
    if (!info?.isFile() || info.isSymbolicLink()) throw new Error(`Missing private media import: ${match[1]}`)
  }
  const build = resolve('dist-personal')
  if (await exists(build)) await writeFile('.ctm-personal.sha256', `${await contentDigest(build)}\n`)
  console.log(`Checked ${entries.length} private image files`)
}

const [command, ...args] = process.argv.slice(2)
try {
  if (command === 'prepare') await prepare(args)
  else if (command === 'check') await check()
  else usage()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
