import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { reader } from '../tools/reader.ts'
import { handAssets } from '../tools/hand-assets.ts'

const worker = 'christmas-tree-memory-demo'
const hostname = 'christmas.ychub.xyz'
const config = 'wrangler.tree.jsonc'
const versionPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const read = file => readFileSync(file, 'utf8')

function requireCheck(condition, reason) {
  if (!condition) throw new Error(reason)
}

export function verifyConfig(value) {
  requireCheck(isDeepStrictEqual(value, {
    $schema: './node_modules/wrangler/config-schema.json',
    name: 'midnight-memories-tree-public', compatibility_date: '2026-12-01',
    workers_dev: false, preview_urls: false,
    routes: [{ pattern: 'tree.ychub.xyz', custom_domain: true }],
    main: './deploy/tree-worker.js',
    assets: { directory: './dist-demo', binding: 'ASSETS',
      run_worker_first: ['/', '/index.html', '/read', '/read.html', '/demo/snowfall.mp3', '/demo/03.mp4', '/demo/06.mp4'] },
  }), 'Unexpected public Worker settings')
}

export function verifyMapping(domains, versions) {
  requireCheck(domains.length === 1 && domains[0].hostname === hostname &&
    domains[0].service === worker && domains[0].environment === 'production', 'Domain mapping mismatch')
  requireCheck(versions.length === 1 && versions[0].percentage === 100 &&
    versionPattern.test(versions[0].version_id), 'Expected one stable version')
  return versions[0].version_id
}

export function inspectDemo(root = 'dist', target = 'pages') {
  requireCheck(['pages', 'demo', 'primary'].includes(target), 'Unknown target')
  requireCheck(sha(read('src/content/demo.ts')) === 'f2469a7e3c07bca7911764cae5b34a5d8b96cbc5352331813a50f1c2cfca64af' &&
    sha(read('src/content/experience.ts')) === '848d39ac9eefc4566faa5fc2680d7a3015725c309f4dcc0383cc6d7191d9346f', 'Unreviewed demo content')
  const clips = new Map([
    ['demo/03.mp4', 'bf2e2d987c4929a930860b37bcfdc02999f86b2acab7e679f5a3c49d0d85ca42'],
    ['demo/06.mp4', 'c143614a18934c2cfbc4de716a4af72309f179b1371c6aa4b6fbbeaede8b2c09'],
  ])
  const files = new Map()
  let protectedReference = false
  const media = createHash('sha256')
  requireCheck(lstatSync(root).isDirectory(), 'Invalid output directory')
  for (const path of readdirSync(root, { recursive: true }).sort()) {
    const file = `${root}/${path}`
    if (['assets', 'demo', 'hand-v1', 'hand-v1/wasm'].includes(path)) {
      requireCheck(lstatSync(file).isDirectory(), 'Invalid asset directory')
      continue
    }
    requireCheck(lstatSync(file).isFile(), 'Unexpected directory or link')
    const bytes = readFileSync(file)
    requireCheck(bytes.length, 'Empty file')
    if (clips.has(path)) {
      requireCheck(sha(bytes) === clips.get(path), 'Unreviewed demo movie')
    } else if (path.startsWith('hand-v1/')) {
      requireCheck(handAssets.get(path.slice(8)) === sha(bytes), 'Unreviewed hand asset')
    } else if (/^(demo\/\d\d(-sm)?\.webp|demo\/snowfall\.mp3|star\.svg|midnight\.webp)$/.test(path)) {
      media.update(path).update(bytes)
    } else {
      requireCheck(/^(index\.html|read\.html|_headers|robots\.txt|font-licenses\.txt|three-license\.txt|assets\/(?:hand\.worker|[\w-]+)-[\w-]{8}\.(js|css|woff2?))$/.test(path), 'Unexpected public file')
      if (/\.(html|css|js)$/.test(path) || path === '_headers') {
        let text = bytes.toString()
        protectedReference ||= /score(?:-2)?\.(?:mp3|json)|\/api\/(?:session|logout)|primary-content\//i.test(text)
        if (/^assets\/LivePhotoPlayer-[\w-]{8}\.js$/.test(path)) {
          text = text.replace(/https:\/\/cdn\.apple-livephotoskit\.com\/lpk\/1\/livephotoskit\.js(?=["'`])/, '')
        }
        if (!/^assets\/connect-[\w-]{8}\.js$/.test(path)) {
          requireCheck(!/getUserMedia|mediaDevices/i.test(text), 'Private or remote reference')
        }
        if (path !== '_headers' && !/^assets\/(?:hand\.worker|connect)-/.test(path)) {
          requireCheck(!text.includes('hand_landmarker'), 'Unexpected model reference')
        }
        requireCheck(!/local-track\.mp3|dist-personal|private\/|SoftAccessGate|PRIMARY_PIN|SESSION_SECRET|\/api\/unlock|BEGIN [A-Z ]*PRIVATE KEY|Bearer\s+[\w.-]{12}|(?:ghp_|github_pat_|AKIA)[\w-]{12}|["']?\bpin["']?\s*[:=]\s*["']?\d{6,}|https?:\/\/(?!www\.w3\.org\/|gsap\.com\b|local\.invalid\b)/i.test(text), 'Private or remote reference')
      }
    }
    files.set(path, sha(bytes))
  }
  for (const file of clips.keys()) requireCheck(files.has(file), 'Missing demo movie')
  requireCheck(media.digest('hex') === '5d8eb88149265010e013dbdf8aa3e8864c50bff447adcf4af2f277bc0a5a7c7e', 'Unreviewed demo media')
  const html = read(`${root}/index.html`)
  for (const file of handAssets.keys()) requireCheck(files.has(`hand-v1/${file}`), 'Missing hand asset')
  requireCheck(files.get('read.html') === sha(reader()) && html.includes('id="startup-read"'), 'Missing or modified reader')
  const primary = target === 'primary'
  requireCheck(html.includes('name="experience" content="primary"') === primary, 'Wrong experience target')
  requireCheck(primary === protectedReference, 'Private or remote reference mismatch')
  const adapters = [...files.keys()].filter(path => /^assets\/connect-[\w-]{8}\.js$/.test(path))
  requireCheck(adapters.length === 1 && html.includes(`href="./${adapters[0]}"`) &&
    read(`${root}/${adapters[0]}`).includes('getUserMedia'), 'Unexpected camera adapter')
  requireCheck(!/hand-v1\/|hand\.worker-|apple-livephotoskit/i.test(html), 'Unexpected preload')
  const entry = html.match(/src="\.\/(assets\/index-[\w-]+\.js)"/)?.[1]
  requireCheck(files.has(entry) && read(`${root}/${entry}`).includes('/api/logout') === primary, 'Wrong session contract')
  requireCheck(files.has(entry) && read(`${root}/${entry}`).includes('The Porch Light') &&
    !/noindex/i.test(html) && read(`${root}/robots.txt`) === 'User-agent: *\nAllow: /\n' &&
    read(`${root}/_headers`).includes('camera=(self), microphone=(), geolocation=()'), 'Unexpected public entry')
  return files
}

function run(command, args, input) {
  try {
    return execFileSync(command, args, { input, encoding: 'utf8', stdio: 'pipe', timeout: 180000,
      env: { ...process.env, NO_COLOR: '1', WRANGLER_SEND_METRICS: 'false' } })
  } catch (error) {
    const output = `${error.stdout} ${error.stderr}`
    const reason = output.match(/ETIMEDOUT|ECONNRESET|fetch failed|authentication error|conflicting remote changes|code: \d+/i)
    throw new Error(`${command} ${args[0]} failed${reason ? ` (${reason[0]})` : ''}`)
  }
}

const wrangler = (...args) => run('node_modules/.bin/wrangler', [...args, '-c', config])
const git = (...args) => run('git', args).trim()

export function withoutEdgeScripts(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, tag =>
    /static\.cloudflareinsights\.com\/beacon\.min\.js|\/cdn-cgi\/challenge-platform\//.test(tag) ? '' : tag)
    .replace(/\s*<\/body>/, '</body>').trim()
}

export function inventory(target, root = target === 'pages' ? 'dist' : `dist-${target}`) {
  const files = inspectDemo(root, target)
  return { target, commit: git('rev-parse', 'HEAD'), lock: sha(readFileSync('package-lock.json')),
    files: files.size, digest: sha(JSON.stringify([...files])) }
}

async function main() {
  const option = process.argv[2]
  requireCheck(process.argv.length <= 3 && [undefined, '--check-built', '--status', '--pages'].includes(option),
    'Static publishing disabled: primary requires server authorization')
  if (option === '--pages') return console.log(inventory('pages'))
  verifyConfig(JSON.parse(read(config)))
  if (option !== '--status') {
    requireCheck(!lstatSync('dist-demo', { throwIfNoEntry: false })?.isSymbolicLink(), 'Unsafe build directory')
    if (!option) run('npm', ['run', 'build:demo'])
    const record = inventory('demo')
    wrangler('deploy', '--dry-run')
    wrangler('versions', 'upload', '--dry-run')
    requireCheck(JSON.stringify(record) === JSON.stringify(inventory('demo')), 'Changed build or checkout')
    console.log(record, 'dry runs passed')
    return
  }
  const { status } = await import('./tree.mjs')
  console.log(await status())
}

if (import.meta.main) main().catch(error => {
  console.error(error.constructor === Error ? error.message : 'Demo verification failed')
  process.exitCode = 1
})
