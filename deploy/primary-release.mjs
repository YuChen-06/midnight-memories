import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { isDeepStrictEqual } from 'node:util'
import { inventory, verifyMapping, withoutEdgeScripts } from './demo.mjs'

import { protectedReader as reader } from '../tools/reader.ts'
import { stageTrack, trackRecord } from './primary-track.mjs'
import { contentRecord, stageContent } from '../tools/primary-content.mjs'

const config = 'wrangler.primary.jsonc'
const recoveryConfig = 'deploy/primary/maintenance.jsonc'
const recoveryLabel = () => 'Primary maintenance ' + fingerprint(read('deploy/primary/maintenance.js'))
const host = 'christmas.ychub.xyz'
const origin = 'https://' + host
const freeze = '.wrangler/primary-freeze.json'
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const usage = 'npm run deploy:primary -- [preflight | dry-run | stage-maintenance | upload | deploy CANDIDATE MAINTENANCE | verify [CANDIDATE] | rollback MAINTENANCE]'
const read = path => readFileSync(path, 'utf8')
const json = path => JSON.parse(read(path))
class ReleaseError extends Error {}
function check(ok, message) {
  if (!ok) throw new ReleaseError(message)
}

function validateConfig() {
  check(isDeepStrictEqual(json(config), {
    name: 'christmas-tree-memory-demo', compatibility_date: '2026-12-01',
    main: './deploy/primary/worker.js', workers_dev: false, preview_urls: false,
    assets: { directory: './dist-primary', binding: 'ASSETS', run_worker_first: true },
    secrets: { required: ['PRIMARY_PIN', 'SESSION_SECRET'] },
    ratelimits: [{ name: 'PIN_LIMITER', namespace_id: '701', simple: { limit: 8, period: 60 } }],
  }), 'Unexpected Primary configuration')
  check(isDeepStrictEqual(json(recoveryConfig), {
    name: json(config).name, compatibility_date: json(config).compatibility_date,
    main: './maintenance.js', workers_dev: false, preview_urls: false,
  }), 'Unexpected maintenance configuration')
  const pinned = json('package-lock.json').packages['node_modules/wrangler'].version
  check(pinned === json('package.json').devDependencies.wrangler &&
    pinned === json('node_modules/wrangler/package.json').version, 'Install the pinned Wrangler version')
}

function snapshot() {
  const artifact = inventory('primary')
  check(!lstatSync('dist-primary/primary-content', { throwIfNoEntry: false }),
    'Primary content exists outside the frozen input')
  if (process.env.MM_PRIMARY_CONTENT) check(process.env.MM_PRIMARY_AUDIO, 'Protected content requires the reviewed track')
  const sources = createHash('sha256')
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--',
    config, 'deploy/primary', 'deploy/primary-release.mjs', 'deploy/primary-track.mjs', 'deploy/demo.mjs', 'tools', 'src', 'public',
    'package.json', 'index.html', 'vite.config.ts', 'tsconfig.json'], { encoding: 'utf8', stdio: 'pipe' })
  for (const file of files.split('\0').filter(Boolean).sort()) {
    check(lstatSync(file).isFile(), 'Invalid Primary source')
    sources.update(file + '\0').update(createHash('sha256').update(readFileSync(file)).digest())
  }
  return {
    ...artifact,
    track: trackRecord(process.env.MM_PRIMARY_AUDIO) ?? null,
    content: contentRecord(process.env.MM_PRIMARY_CONTENT),
    sources: sources.digest('hex'),
  }
}

function fingerprint(record) {
  return createHash('sha256').update(JSON.stringify(record)).digest('base64url')
}

export function confirmPin(pin, repeat) {
  check(typeof pin === 'string' && /^[0-9]{6}$/.test(pin) && pin === repeat, 'Enter six matching ASCII digits twice')
  return pin
}

async function hiddenPin() {
  check(process.stdin.isTTY && process.stderr.isTTY, 'Use an interactive terminal for hidden PIN entry')
  const input = createInterface({ input: process.stdin, terminal: true,
    output: new Writable({ write(chunk, encoding, done) { done() } }) })
  const cancel = new AbortController()
  input.on('SIGINT', () => cancel.abort())
  input.on('close', () => cancel.abort())
  async function ask(prompt) {
    process.stderr.write(prompt)
    return input.question('', { signal: cancel.signal })
  }
  try {
    const pin = await ask('Primary PIN (six digits, hidden) ')
    const repeat = await ask('\nRepeat PIN (hidden) ')
    return confirmPin(pin, repeat)
  } finally {
    input.close()
    process.stderr.write('\n')
  }
}

function wrangler(account, ...args) {
  const env = { ...process.env, CI: '1', NO_COLOR: '1', WRANGLER_SEND_METRICS: 'false',
    WRANGLER_WRITE_LOGS: 'false', WRANGLER_LOG_SANITIZE: 'true' }
  for (const key of ['PRIMARY_PIN', 'SESSION_SECRET', 'CLOUDFLARE_ENV', 'CF_API_BASE_URL',
    'CLOUDFLARE_API_BASE_URL', 'WRANGLER_OUTPUT_FILE_PATH', 'WRANGLER_OUTPUT_FILE_DIRECTORY']) delete env[key]
  if (account) env.CLOUDFLARE_ACCOUNT_ID = account
  try {
    const file = args.includes('--maintenance-only') ? recoveryConfig : config
    return execFileSync('node_modules/.bin/wrangler', [...args.filter(arg => arg !== '--maintenance-only'), '-c', file], {
      env, stdio: 'pipe', encoding: 'utf8', timeout: 180000,
    })
  } catch {
    throw new ReleaseError('Wrangler ' + args[0] + ' failed. Check status before retrying.')
  }
}

function primaryBindings(version) {
  const bindings = version.resources.bindings
  const types = { ASSETS: 'assets', PIN_LIMITER: 'ratelimit', PRIMARY_PIN: 'secret_text', SESSION_SECRET: 'secret_text' }
  return bindings.length === 4 && Object.entries(types).every(([name, type]) =>
    bindings.some(binding => binding.name === name && binding.type === type))
}

function cloud(run, request, writing) {
  const identity = JSON.parse(run(undefined, 'whoami', '--json'))
  const account = identity.accounts?.[0]?.id
  check(identity.loggedIn && identity.accounts.length === 1 && /^[a-f0-9]{32}$/.test(account) &&
    (!process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID === account) &&
    (!writing || identity.tokenPermissions?.includes('workers_scripts:write')),
  'Unverified Cloudflare account or permissions')
  const command = (...args) => run(account, ...args)
  const query = (...args) => JSON.parse(command(...args, '--json'))
  const { token } = query('auth', 'token')
  check(typeof token === 'string' && token.length, 'Cloudflare authorization unavailable')

  async function lookup(path) {
    const url = 'https://api.cloudflare.com/client/v4/accounts/' + account + '/workers/' + path
    const response = await request(url, { headers: { Authorization: 'Bearer ' + token },
      redirect: 'error', signal: AbortSignal.timeout(20000) })
    const data = response.ok && await response.json()
    check(data.success === true, 'Cloudflare lookup failed')
    return data.result
  }

  async function endpoints() {
    const { enabled, previews_enabled } = await lookup('scripts/christmas-tree-memory-demo/subdomain')
    check(typeof enabled === 'boolean' && typeof previews_enabled === 'boolean', 'Invalid endpoint settings')
    return { workers_dev: enabled, previews_enabled }
  }

  async function current() {
    const domains = await lookup('domains?hostname=' + host)
    const { versions } = query('deployments', 'status')
    try {
      const id = verifyMapping(domains, versions)
      if (typeof id === 'string') return id
    } catch {}
    throw new ReleaseError('Expected the Primary domain and one production version at 100%')
  }

  function view(id) {
    const version = query('versions', 'view', id)
    check(version.id === id && Array.isArray(version.resources?.bindings) &&
      (!version.resources.bindings.length || primaryBindings(version)), 'Unexpected Worker version or bindings')
    return version
  }
  function pending(stable) {
    const versions = query('versions', 'list')
    const current = versions.find(item => item.id === stable)
    check(Number.isInteger(current?.number), 'Stable version missing from recent history')
    return versions.filter(item => item.number > current.number)
  }
  return { command, current, view, endpoints, pending }
}

function upload(command, pin, message) {
  if (!pin) return versionId(command('versions', 'upload', '--strict', '--message', message))
  const secret = randomBytes(32).toString('hex')
  const dir = mkdtempSync(join(tmpdir(), 'primary-secrets-'))
  try {
    const file = join(dir, 'secrets.json')
    writeFileSync(file, JSON.stringify({ PRIMARY_PIN: pin, SESSION_SECRET: secret }), { flag: 'wx', mode: 0o600 })
    const output = command('versions', 'upload', '--strict', '--message', message, '--secrets-file', file)
    return versionId(output)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function versionId(output) {
  const matches = [...output.matchAll(/^Worker Version ID:\s*([a-f0-9-]+)\s*$/gm)]
  check(matches.length === 1 && uuid.test(matches[0][1]), 'Could not identify uploaded version')
  return matches[0][1]
}

async function verifySite(request, pin, record) {
  async function probe(path, status, options) {
    const response = await request(origin + path, { ...options, redirect: 'error', cache: 'no-store',
      signal: AbortSignal.timeout(20000) })
    check(response.status === status && /\bno-store\b/i.test(response.headers.get('cache-control')),
      'Unexpected Primary response or cache policy')
    return response
  }
  const gate = await (await probe('/', 200)).text()
  check(gate.includes('/api/unlock') && !/<canvas|<audio|assets\//i.test(gate), 'Primary gate unavailable')
  const html = read('dist-primary/index.html')
  const entry = html.match(/src="\.\/(assets\/index-[\w-]+\.js)"/)[1]
  for (const path of ['/' + entry, '/score.mp3', '/score-2.mp3', '/score.json', '/demo/snowfall.mp3', '/hand-v1/hand_landmarker.task', '/read.html', '/primary-content/content.json', '/reader-session.js']) {
    await probe(path, 401)
  }
  const unlocked = await probe('/api/unlock', 204, { method: 'POST', headers: { Origin: origin }, body: await pin() })
  const cookie = unlocked.headers.get('set-cookie')
  check(/^__Host-midnight=[^;]+; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=1800$/.test(cookie),
    'Invalid Primary session')
  const headers = { Cookie: cookie.split(';')[0] }
  try {
    const page = await (await probe('/', 200, { headers })).text()
    check(withoutEdgeScripts(page) === withoutEdgeScripts(html) &&
      await (await probe('/' + entry, 200, { headers })).text() === read('dist-primary/' + entry),
    'Live application differs from the frozen Primary release')
    if (record.content) {
      const session = await (await probe('/api/session', 200, { headers })).json()
      check(session.album === true && session.remaining > 0 && session.remaining <= 1800, 'Protected album unavailable')
      const file = join(process.env.MM_PRIMARY_CONTENT, 'content.json')
      const album = json(file)
      check(await (await probe('/primary-content/content.json', 200, { headers })).text() === read(file),
        'Live album differs from approved content')
      const reading = await (await probe('/read', 200, { headers })).text()
      check(withoutEdgeScripts(reading) === withoutEdgeScripts(reader(album)), 'Static reader differs from the approved album')
      for (const item of album.manifest.memories) {
        for (const path of [item.thumbnail, item.medium, item.image].filter(Boolean)) {
          await probe(path, 401, { method: 'HEAD' })
          await probe(path, 200, { headers, method: 'HEAD' })
        }
        if (item.videoSrc) {
          await probe(item.videoSrc, 401, { method: 'HEAD' })
          const clip = await probe(item.videoSrc, 206, { headers: { ...headers, Range: 'bytes=0-3' } })
          check(clip.headers.get('content-type')?.startsWith('video/mp4') &&
            (await clip.arrayBuffer()).byteLength === 4, 'Movie range unavailable')
        }
      }
    }
    for (const path of record.track?.next ? ['/score.mp3', '/score-2.mp3'] : record.track ? ['/score.mp3'] : []) await probe(path, 206, { headers: { ...headers, Range: 'bytes=0-3' } })
  } finally {
    const logout = await probe('/api/logout', 204, { method: 'POST', headers: { ...headers, Origin: origin } })
    check(/Max-Age=0$/.test(logout.headers.get('set-cookie')), 'Logout verification failed')
  }
}

function maintenance(version) {
  check(!version.resources.bindings.length && version.resources.script?.handlers?.includes('fetch') &&
    version.annotations?.['workers/message'] === recoveryLabel(),
    'Rollback requires a dedicated maintenance Worker with no bindings')
}

export async function release(args, { run = wrangler, request = fetch, pin = hiddenPin, inspect = snapshot } = {}) {
  const [option = 'preflight', id, recovery] = args
  const action = option.replace(/^--/, '')
  if (action === 'help' && args.length === 1) return usage
  check(['preflight', 'dry-run', 'stage-maintenance', 'upload', 'deploy', 'verify', 'rollback'].includes(action) &&
    args.length <= (action === 'deploy' ? 3 : ['verify', 'rollback'].includes(action) ? 2 : 1) &&
    (!['deploy', 'rollback'].includes(action) || id) && (action !== 'deploy' || recovery) &&
    args.slice(1).every(value => uuid.test(value)), usage)
  validateConfig()
  // Recovery must still work with a missing or damaged local build.
  const record = action === 'rollback' ? undefined : inspect()
  function withAssets(command) {
    if (!record?.track && !record?.content) return command([])
    const dir = mkdtempSync(join(tmpdir(), 'primary-assets-'))
    try {
      const assets = join(dir, 'dist')
      cpSync('dist-primary', assets, { recursive: true })
      check(isDeepStrictEqual(inventory('primary'), inventory('primary', assets)), 'Staged asset mismatch')
      if (record.track) stageTrack(process.env.MM_PRIMARY_AUDIO, assets, record.track)
      const sizes = { '/score.mp3': lstatSync(join(assets, 'score.mp3')).size }
      if (record.track?.next) sizes['/score-2.mp3'] = lstatSync(join(assets, 'score-2.mp3')).size
      if (record.content) {
        check(isDeepStrictEqual(record.content, stageContent(process.env.MM_PRIMARY_CONTENT, assets)),
          'Staged Primary content mismatch')
        const album = json(join(assets, 'primary-content/content.json'))
        for (const path of ['/primary-content/content.json', ...album.manifest.memories.map(m => m.videoSrc).filter(Boolean)]) {
          sizes[path] = lstatSync(join(assets, path)).size
        }
        writeFileSync(join(assets, 'read.html'), reader(album))
        cpSync('deploy/primary/reader-session.js', join(assets, 'reader-session.js'))
      }
      return command(['--assets', assets, '--define', 'MM_MEDIA_SIZES:' + JSON.stringify(sizes)])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  const unchanged = () => check(isDeepStrictEqual(record, inspect()), 'Primary inventory or sources changed')
  if (action === 'dry-run') {
    withAssets(args => run(undefined, 'deploy', '--dry-run', '--no-autoconfig', ...args))
    run(undefined, 'versions', 'upload', '--dry-run', '--maintenance-only')
    withAssets(args => run(undefined, 'versions', 'upload', '--dry-run', ...args))
    unchanged()
    mkdirSync('.wrangler', { recursive: true })
    check(lstatSync('.wrangler').isDirectory(), 'Unsafe freeze directory')
    const temp = freeze + '.' + process.pid
    writeFileSync(temp, JSON.stringify(record), { flag: 'wx', mode: 0o600 })
    renameSync(temp, freeze)
    return { action, ...record }
  }
  if (!['preflight', 'rollback'].includes(action)) {
    check(isDeepStrictEqual(record, json(freeze)), 'Primary freeze mismatch. Repeat dry-run after review.')
  }

  if (record?.content && ['upload', 'deploy'].includes(action)) {
    check(process.env.MM_APPROVED_DIGEST === record.content.digest, 'Author approval missing or content changed')
  }
  const remote = cloud(run, request, ['stage-maintenance', 'upload', 'deploy', 'rollback'].includes(action))
  const stable = await remote.current()
  const active = remote.view(stable)
  if (action === 'rollback') {
    check(id !== stable && primaryBindings(active), 'Expected an active Primary and a separate maintenance version')
    maintenance(remote.view(id))
    check(await remote.current() === stable, 'Production changed before rollback')
    remote.command('versions', 'deploy', id + '@100%', '--yes')
    check(await remote.current() === id, 'Maintenance deployment unconfirmed')
    for (const path of ['/', '/demo/snowfall.mp3']) {
      const response = await request(origin + path, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20000) })
      check(response.status === 503 && response.headers.get('cache-control')?.includes('no-store'),
        'Maintenance response unconfirmed')
    }
    return { action, previous: stable, maintenance: id }
  }
  const settings = await remote.endpoints()
  const pending = remote.pending(stable)
  if (action === 'preflight') {
    unchanged()
    return { action, stable, pending: pending.map(v => v.id), bindings: active.resources.bindings.map(b => [b.name, b.type]), ...settings, ...record }
  }
  // The existing triggers remain untouched. The Worker rejects non-production origins before serving assets.
  check(settings.workers_dev === settings.previews_enabled, 'Unreviewed workers.dev or preview URLs change')
  if (action === 'stage-maintenance') {
    check(!pending.length && !primaryBindings(active), 'Review existing candidates or use the existing recovery version')
    unchanged()
    const recovery = versionId(remote.command('versions', 'upload', '--maintenance-only', '--strict', '--message', recoveryLabel()))
    maintenance(remote.view(recovery))
    check(await remote.current() === stable, 'Production changed during staging')
    return { action, stable, recovery }
  }

  // Bind the immutable version to both its reviewed files and the production version it may replace.
  const prefix = 'Primary ' + fingerprint(record) + ' '
  const message = prefix + stable
  function candidate(version) {
    const label = version.annotations?.['workers/message']
    check(primaryBindings(version) && label?.startsWith(prefix) && uuid.test(label.slice(prefix.length)) &&
      version.id !== label.slice(prefix.length) && (action === 'verify' || label === message),
    'Candidate does not match the frozen release or stable version')
  }
  if (action === 'verify') {
    check(!id || id === stable, 'Expected candidate is not live')
    candidate(active)
    await verifySite(request, pin, record)
    unchanged()
    check(await remote.current() === stable, 'Production changed during verification')
    return { action, verified: stable }
  }
  if (action === 'upload') {
    check(record.track || process.env.MM_PRIMARY_SYNTHETIC === '1',
      'Choose a protected audio package or explicitly select synthetic audio')
    for (const item of pending) maintenance(remote.view(item.id))
    const code = primaryBindings(active) ? undefined : await pin()
    check(await remote.current() === stable, 'Production changed before upload')
    unchanged()
    const uploaded = withAssets(args => upload((...flags) => remote.command(...flags, ...args), code, message))
    candidate(remote.view(uploaded))
    unchanged()
    check(await remote.current() === stable, 'Production changed during upload')
    return { action, stable, candidate: uploaded }
  }
  check(id !== stable && id !== recovery, 'Candidate must differ from stable and maintenance')
  candidate(remote.view(id))
  maintenance(remote.view(recovery))
  check(await remote.current() === stable, 'Production changed before deployment')
  unchanged()
  remote.command('versions', 'deploy', id + '@100%', '--yes')
  check(await remote.current() === id, 'Primary deployment unconfirmed')
  return { action, previous: stable, candidate: id, maintenance: recovery }
}

if (import.meta.main) {
  process.chdir(join(import.meta.dirname, '..'))
  release(process.argv.slice(2)).then(result => {
    if (result && typeof result === 'object' && 'track' in result) result.track = !!result.track
    console.log(result)
  }).catch(error => {
    console.error(error instanceof ReleaseError ? error.message : 'Primary release failed. Check build, freeze and Cloudflare status.')
    process.exitCode = 1
  })
}
