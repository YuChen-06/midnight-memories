import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { handAssets } from '../tools/hand-assets.ts'

const worker = 'christmas-tree-memory-demo'
const hostname = 'christmas.ychub.xyz'
const config = 'wrangler.jsonc'
const versionPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const read = file => readFileSync(file, 'utf8')

function requireCheck(condition, reason) {
  if (!condition) throw new Error(reason)
}

export function verifyConfig(value) {
  requireCheck(value.name === worker && value.assets?.directory === './dist' &&
    Object.keys(value.assets).length === 1 && value.workers_dev === true &&
    Object.keys(value).every(key => ['name', 'compatibility_date', 'assets', 'previews', 'workers_dev'].includes(key)) &&
    !Object.keys(value.previews ?? {}).length, 'Unexpected Worker settings')
}

export function verifyMapping(domains, versions) {
  requireCheck(domains.length === 1 && domains[0].hostname === hostname &&
    domains[0].service === worker && domains[0].environment === 'production', 'Domain mapping mismatch')
  requireCheck(versions.length === 1 && versions[0].percentage === 100 &&
    versionPattern.test(versions[0].version_id), 'Expected one stable version')
  return versions[0].version_id
}

export function inspectDemo(root = 'dist') {
  requireCheck(sha(read('src/content/demo.ts')) === 'aa20a0ad7507e8a7a93bbf2f38eee729867c7b7a8e03d1bf5ca48f65acbeee06' &&
    sha(read('src/content/experience.ts')) === 'fcb75ec9c8e5a7bce1622d26ef96422529874654737460d619aeaf14e71390f5', 'Unreviewed demo content')
  const files = new Map()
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
    if (path.startsWith('hand-v1/')) {
      requireCheck(handAssets.get(path.slice(8)) === sha(bytes), 'Unreviewed hand asset')
    } else if (/^(demo\/\d\d(-sm)?\.webp|demo\/snowfall\.mp3|star\.svg|midnight\.webp)$/.test(path)) {
      media.update(path).update(bytes)
    } else {
      requireCheck(/^(index\.html|_headers|robots\.txt|font-licenses\.txt|three-license\.txt|assets\/(?:hand\.worker|[\w-]+)-[\w-]{8}\.(js|css|woff2?))$/.test(path), 'Unexpected public file')
      if (/\.(html|css|js)$/.test(path) || path === '_headers') {
        let text = bytes.toString()
        if (/^assets\/LivePhotoPlayer-[\w-]{8}\.js$/.test(path)) {
          text = text.replace(/https:\/\/cdn\.apple-livephotoskit\.com\/lpk\/1\/livephotoskit\.js(?=["'`])/, '')
        }
        if (!/^assets\/connect-[\w-]{8}\.js$/.test(path)) {
          requireCheck(!/getUserMedia|mediaDevices/i.test(text), 'Private or remote reference')
        }
        if (path !== '_headers' && !path.startsWith('assets/hand.worker-')) requireCheck(!text.includes('hand_landmarker'), 'Unexpected model reference')
        requireCheck(!/dist-personal|private\/|SoftAccessGate|BEGIN [A-Z ]*PRIVATE KEY|Bearer\s+[\w.-]{12}|(?:ghp_|github_pat_|AKIA)[\w-]{12}|["']?\bpin["']?\s*[:=]\s*["']?\d{6}|https?:\/\/(?!www\.w3\.org\/|gsap\.com\b|local\.invalid\b)/i.test(text), 'Private or remote reference')
      }
    }
    files.set(path, sha(bytes))
  }
  requireCheck(media.digest('hex') === '5d8eb88149265010e013dbdf8aa3e8864c50bff447adcf4af2f277bc0a5a7c7e', 'Unreviewed demo media')
  const html = read(`${root}/index.html`)
  for (const file of handAssets.keys()) requireCheck(files.has(`hand-v1/${file}`), 'Missing hand asset')
  requireCheck(!/hand-v1\/|connect-|hand\.worker-|apple-livephotoskit/i.test(html), 'Unexpected preload')
  const entry = html.match(/src="\.\/(assets\/index-[\w-]+\.js)"/)?.[1]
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

function status(account) {
  verifyConfig(JSON.parse(read(config)))
  const token = JSON.parse(wrangler('auth', 'token', '--json')).token
  const domains = JSON.parse(run('curl', ['--fail', '--silent', '--http1.1', '--max-time', '20', '--retry', '3',
    '--retry-all-errors', '-H', '@-', `https://api.cloudflare.com/client/v4/accounts/${account}/workers/domains?hostname=${hostname}`],
  `Authorization: Bearer ${token}\n`))
  requireCheck(domains.success, 'Domain lookup failed')
  const deployment = JSON.parse(wrangler('deployments', 'status', '--json'))
  return verifyMapping(domains.result, deployment.versions)
}

async function request(path, missing = false) {
  const response = await fetch(`https://${hostname}/${path}`, {
    redirect: 'error', signal: AbortSignal.timeout(20000), cache: 'no-store',
  })
  const cache = response.headers.get('cache-control') ?? ''
  if (missing) {
    await response.body?.cancel()
    requireCheck(response.status === 404 && !cache.includes('immutable'), 'Incorrect missing asset policy')
    return
  }
  requireCheck(response.ok, 'Unhealthy public response')
  if (!path) requireCheck(cache.includes('must-revalidate') && cache.includes('max-age=0'), 'HTML cache mismatch')
  if (/^(assets|hand-v1)\//.test(path)) requireCheck(cache.includes('immutable') && cache.includes('31536000'), 'Asset cache mismatch')
  return Buffer.from(await response.arrayBuffer())
}

async function retry(action) {
  for (let attempt = 0; ; attempt++) {
    try { return await action() } catch (error) {
      if (attempt === 4) throw error
      await delay(3000)
    }
  }
}

export function withoutEdgeScripts(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, tag =>
    /static\.cloudflareinsights\.com\/beacon\.min\.js|\/cdn-cgi\/challenge-platform\//.test(tag) ? '' : tag)
    .replace(/\s*<\/body>/, '</body>').trim()
}

async function health(files) {
  const html = withoutEdgeScripts(read('dist/index.html'))
  await retry(async () => {
    requireCheck(withoutEdgeScripts((await request('')).toString()) === html, 'HTML mismatch')
    const response = await fetch(`https://${hostname}/`, { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(20000) })
    requireCheck(response.headers.get('permissions-policy')?.includes('camera=(self), microphone=()'), 'Camera policy mismatch')
  })
  await retry(() => request('assets/unknown-demo-chunk.js', true))
  await retry(() => request('hand-v1/missing.wasm', true))
  const remaining = [...files.keys()].filter(path => !['_headers', 'index.html'].includes(path))
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (remaining.length) {
      const path = remaining.pop()
      await retry(async () => {
        const bytes = await request(path)
        if (path === 'robots.txt' && bytes.includes('# BEGIN Cloudflare Managed content')) {
          const rules = bytes.toString().split('# END Cloudflare Managed Content')
          requireCheck(rules.length === 2 && rules[0].includes('Allow: /') &&
            (!rules[1].trim() || rules[1].trim() === read('dist/robots.txt').trim()), 'Unexpected managed robots policy')
        } else requireCheck(sha(bytes) === files.get(path), `Asset mismatch ${path}`)
      })
    }
  }))
}

async function main() {
  const publish = process.argv[2] === '--publish'
  requireCheck(process.argv.length === (publish ? 3 : 2), 'Unexpected arguments')
  verifyConfig(JSON.parse(read(config)))
  requireCheck(!lstatSync('dist', { throwIfNoEntry: false })?.isSymbolicLink(), 'Unsafe build directory')
  run('npm', ['run', 'build:demo'])
  const files = inspectDemo()
  wrangler('deploy', '--dry-run')
  wrangler('versions', 'upload', '--dry-run')
  console.log('Synthetic files checked', files.size, 'HTML SHA-256', files.get('index.html'), 'dry runs passed')
  if (!publish) return
  const head = git('rev-parse', 'HEAD')
  const clean = () => requireCheck(!git('status', '--porcelain') && git('branch', '--show-current') === 'main' &&
    git('rev-parse', 'HEAD') === head && JSON.stringify([...inspectDemo()]) === JSON.stringify([...files]), 'Changed build or checkout')
  clean()
  const identity = await retry(() => JSON.parse(wrangler('whoami', '--json')))
  requireCheck(identity.loggedIn && identity.accounts.length === 1 && identity.tokenPermissions.includes('workers_scripts:write'), 'Unverified account or permissions')
  const account = identity.accounts[0].id
  process.env.CLOUDFLARE_ACCOUNT_ID = account
  const stable = await retry(() => status(account))
  const rollback = await retry(() => JSON.parse(wrangler('versions', 'view', stable, '--json')))
  const versions = await retry(() => JSON.parse(wrangler('versions', 'list', '--json')))
  requireCheck(rollback.id === stable && !rollback.resources.bindings.length &&
    versions.slice(0, 99).some(version => version.id === stable), 'Rollback version unavailable or unexpected bindings')
  const previous = await retry(async () => withoutEdgeScripts((await request('')).toString()))
  console.log(worker, 'rollback version', stable)
  clean()
  const upload = wrangler('versions', 'upload', '--strict', '--message', `Synthetic ${head}`)
  const next = upload.match(/Worker Version ID:\s*([\da-f-]+)/i)?.[1]
  requireCheck(versionPattern.test(next) && next !== stable, 'Unconfirmed upload')
  console.log('Uploaded', next)
  requireCheck(await retry(() => status(account)) === stable, 'Deployment changed')
  clean()
  const deploy = version => wrangler('versions', 'deploy', `${version}@100%`, '--yes')
  try {
    deploy(next)
    await retry(() => requireCheck(status(account) === next, 'Deployment not confirmed'))
    await health(files)
    console.log('Healthy', next, new Date().toISOString())
  } catch (error) {
    const current = await retry(() => status(account))
    requireCheck(current === next || current === stable, 'Unexpected deployment. Check manually.')
    if (current === next) deploy(stable)
    await retry(async () => {
      requireCheck(status(account) === stable && withoutEdgeScripts((await request('')).toString()) === previous, 'Rollback unverified')
      for (const [, path] of previous.matchAll(/(?:src|href)="\.?\/(assets\/[\w.-]+\.(?:js|css))"/g)) await request(path)
    })
    console.log('Stable version verified', stable)
    throw error
  }
}

if (import.meta.main) main().catch(error => {
  console.error(error.constructor === Error ? error.message : 'Demo verification failed')
  process.exitCode = 1
})
