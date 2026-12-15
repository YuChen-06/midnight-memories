import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
  access,
  copyFile,
  lstat,
  mkdir,
  readdir,
  readFile,
  rename,
  stat,
  writeFile,
} from 'node:fs/promises'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'
import { imageMagick } from './imagemagick.mjs'

const run = promisify(execFile)
const imageExtensions = new Set(['.avif', '.heic', '.heif', '.jpeg', '.jpg', '.png', '.webp'])
const motionExtensions = new Set(['.mov', '.mp4'])
const mediaExtensions = new Set([...imageExtensions, ...motionExtensions])

function usage() {
  console.error('Usage: npm run personal:media -- prepare --input <directory> [--motion] [--output <directory>] [--draft <file>]')
  console.error('       npm run personal:media -- check')
  process.exitCode = 2
}

function option(args, name, fallback) {
  const index = args.indexOf(name)
  return index === -1 ? fallback : args[index + 1]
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

function slug(value) {
  return value
    .normalize('NFKD')
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 48) || 'memory'
}

async function digest(path) {
  const data = await readFile(path)
  return createHash('sha256').update(data).digest('hex').slice(0, 12)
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
    const hash = createHash('sha256').update(await readFile(path)).digest('hex')
    lines.push(`${hash}  ./${relative(directory, path).replaceAll('\\', '/')}`)
  }
  return createHash('sha256').update(`${lines.join('\n')}\n`).digest('hex')
}

async function convert(command, source, target, size, quality) {
  if (await exists(target)) return
  const temporary = `${target}.tmp-${process.pid}.webp`
  await run(command, [source, '-auto-orient', '-strip', '-resize', `${size}x${size}>`, '-quality', String(quality), temporary])
  await rename(temporary, target)
}

async function copyOriginal(source, output, hash) {
  const extension = extname(source)
  const name = `${slug(basename(source, extension))}-${hash}${extension.toLowerCase()}`
  const target = join(output, name)
  if (!(await exists(target))) await copyFile(source, target)
  else if (await digest(target) !== hash) throw new Error('Conflicting original media file')
  return name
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
    ...(item.files.original ? [`import ${importName(index)}Original from './${importRoot}/${item.files.original}'`] : []),
    ...(item.files.motion ? [`import ${importName(index)}Motion from './${importRoot}/${item.files.motion}'`] : []),
  ])
  const memories = items.map((item, index) => `    {
      id: '${item.id}',
      groupId: 'imported',
      title: '${item.title.replaceAll("'", "\\'")}',
      date: '${item.date}',
      note: '',
      thumbnail: ${importName(index)}Thumbnail,
      medium: ${importName(index)}Medium,
      image: ${importName(index)}Image,
      featured: ${index < 10},
      type: '${item.files.original ? 'live-photo' : item.files.motion ? 'motion-video' : 'image'}',${item.files.original ? `
      photoSrc: ${importName(index)}Original,` : ''}${item.files.motion ? `
      videoSrc: ${importName(index)}Motion,` : ''}
    },`).join('\n')
  return `import type { Manifest } from '${manifestSpecifier}'\n\n${imports.join('\n')}\n\nexport default {\n  groups: [{ id: 'imported', title: 'Imported memories', icon: 'snow' }],\n  memories: [\n${memories}\n  ],\n} satisfies Manifest\n`
}

async function prepare(args) {
  const inputOption = option(args, '--input', '')
  const input = resolve(inputOption)
  const includeMotion = args.includes('--motion')
  const output = resolve(option(args, '--output', 'private/media'))
  const draft = resolve(option(args, '--draft', 'private/manifest.draft.ts'))
  if (!inputOption || !(await exists(input))) throw new Error('Input directory is required')
  if (!(await lstat(input)).isDirectory()) throw new Error('Input must be a directory')
  const files = await walk(input)
  const images = files.filter(file => imageExtensions.has(extname(file).toLowerCase()))
  if (!images.length) throw new Error('No supported images found')
  const command = imageMagick()
  await mkdir(output, { recursive: true })
  const items = []
  const motionFiles = new Map(files
    .filter(file => motionExtensions.has(extname(file).toLowerCase()))
    .sort((left, right) => Number(/\.mov$/i.test(left)) - Number(/\.mov$/i.test(right)))
    .map(file => [`${dirname(file)}\0${basename(file, extname(file)).toLowerCase()}`, file]))
  images.sort((left, right) => {
    const leftMotion = motionFiles.has(`${dirname(left)}\0${basename(left, extname(left)).toLowerCase()}`)
    const rightMotion = motionFiles.has(`${dirname(right)}\0${basename(right, extname(right)).toLowerCase()}`)
    return Number(rightMotion) - Number(leftMotion) || left.localeCompare(right)
  })
  const seen = new Set()
  for (const source of images) {
    const hash = await digest(source)
    if (seen.has(hash)) continue
    seen.add(hash)
    const name = `${slug(basename(source, extname(source)))}-${hash}`
    const files = {
      thumbnail: `${name}-thumb.webp`,
      medium: `${name}-medium.webp`,
      image: `${name}-full.webp`,
    }
    await convert(command, source, join(output, files.thumbnail), 320, 82)
    await convert(command, source, join(output, files.medium), 960, 86)
    await convert(command, source, join(output, files.image), 2400, 90)
    if (includeMotion) {
      const motion = motionFiles.get(`${dirname(source)}\0${basename(source, extname(source)).toLowerCase()}`)
      if (motion) {
        files.motion = await copyOriginal(motion, output, await digest(motion))
        if (/\.jpe?g$/i.test(source) && /\.mov$/i.test(motion)) {
          files.original = await copyOriginal(source, output, hash)
        }
      }
    }
    const modified = await stat(source)
    items.push({
      id: `memory-${hash}`,
      title: basename(source, extname(source)),
      date: new Date(modified.mtimeMs).toISOString().slice(0, 10),
      files,
    })
  }
  if (await exists(draft)) throw new Error(`Draft already exists: ${draft}`)
  await mkdir(dirname(draft), { recursive: true })
  await writeFile(draft, draftText(items, draft, output), 'utf8')
  console.log(`Prepared ${items.length} images`)
  if (items.some(item => item.files.motion)) console.warn('Original paired media retains metadata, including any location data. Review before sharing.')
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
