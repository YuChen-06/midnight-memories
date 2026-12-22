import { execFileSync } from 'node:child_process'
import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { inventory, verifyConfig } from './demo.mjs'

const config = 'wrangler.tree.jsonc'
const worker = 'midnight-memories-tree-public'
const hostname = 'tree.ychub.xyz'
const freeze = '.wrangler/tree-freeze.json'
const json = file => JSON.parse(readFileSync(file))
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
function check(ok, message) { if (!ok) throw new Error(message) }

function validate() {
  check(lstatSync(config).isFile(), 'Unsafe configuration')
  verifyConfig(json(config))
  const pinned = json('package-lock.json').packages['node_modules/wrangler'].version
  check(pinned === json('node_modules/wrangler/package.json').version &&
    pinned === json('package.json').devDependencies.wrangler, 'Expected locked Wrangler')
}
function run(...args) {
  validate()
  for (const key of ['CLOUDFLARE_ENV', 'CF_API_BASE_URL', 'CLOUDFLARE_API_BASE_URL', 'WRANGLER_OUTPUT_FILE_PATH', 'WRANGLER_OUTPUT_FILE_DIRECTORY']) {
    check(!process.env[key], 'Unexpected Wrangler override')
  }
  try {
    return execFileSync('node_modules/.bin/wrangler', [...args, '-c', config], {
      encoding: 'utf8', stdio: 'pipe', timeout: 180000,
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1' },
    })
  } catch { throw new Error('Wrangler action failed. Check status before retrying.') }
}
const query = (...args) => JSON.parse(run(...args, '--json'))
export function verifyTreeMapping(domains, versions) {
  check(domains.length === 1 && domains[0].hostname === hostname && domains[0].service === worker &&
    domains[0].environment === 'production', 'Unexpected public domain')
  check(versions.length === 1 && versions[0].percentage === 100 && uuid.test(versions[0].version_id),
    'Expected one stable public version')
  return versions[0].version_id
}
function view(id, allowStatic = false) {
  const version = query('versions', 'view', id)
  const bindings = version.resources.bindings
  check(version.id === id && (allowStatic && bindings.length === 0 ||
    bindings.length === 1 && bindings[0].name === 'ASSETS' && bindings[0].type === 'assets'),
  'Unexpected public version or binding')
  return version
}
export function status() {
  const who = query('whoami')
  check(who.loggedIn && who.accounts.length === 1 && who.tokenPermissions.includes('workers_scripts:write'), 'Unexpected account')
  const account = who.accounts[0].id
  check(!process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID === account, 'Account changed')
  process.env.CLOUDFLARE_ACCOUNT_ID = account
  const token = query('auth', 'token').token
  function api(path) {
    const body = JSON.parse(execFileSync('curl', ['--fail', '--silent', '--max-time', '30', '-H', '@-',
      'https://api.cloudflare.com/client/v4/accounts/' + account + '/workers/' + path],
    { input: 'Authorization: Bearer ' + token + '\n', stdio: 'pipe' }))
    check(body.success, 'Cloudflare lookup failed')
    return body.result
  }
  const domains = api('domains?hostname=' + hostname)
  const endpoint = api('scripts/' + worker + '/subdomain')
  check(endpoint.enabled === false && endpoint.previews_enabled === false, 'Unexpected public preview')
  const stable = verifyTreeMapping(domains, query('deployments', 'status').versions)
  view(stable, true)
  return { worker, hostname, stable }
}
function record() {
  validate()
  const assets = inventory('demo')
  const hash = createHash('sha256').update(assets.digest)
  for (const file of [config, 'deploy/tree-worker.js']) {
    check(lstatSync(file).isFile(), 'Unsafe public source')
    hash.update(readFileSync(file))
  }
  return { worker, hostname, ...assets, digest: hash.digest('hex') }
}
function main([action = 'check', expected, ...rest]) {
  check(!rest.length && (action === 'deploy' ? uuid.test(expected) : !expected), 'Unexpected version arguments')
  if (action === 'status') return status()
  const frozen = record()
  if (action === 'check') return frozen
  const unchanged = () => check(isDeepStrictEqual(frozen, record()), 'Public output changed')
  if (action === 'dry-run') {
    run('deploy', '--dry-run', '--no-autoconfig')
    run('versions', 'upload', '--dry-run')
    unchanged()
    mkdirSync('.wrangler', { recursive: true })
    check(lstatSync('.wrangler').isDirectory(), 'Invalid freeze directory')
    const temp = freeze + '.' + process.pid
    writeFileSync(temp, JSON.stringify(frozen), { flag: 'wx', mode: 0o600 })
    renameSync(temp, freeze)
    return frozen
  }
  check(action === 'deploy' && isDeepStrictEqual(json(freeze), frozen), 'Use check, dry-run, status or deploy STABLE')
  check(status().stable === expected, 'Unexpected active version')
  const message = 'Tree ' + frozen.digest + ' ' + expected
  const versions = query('versions', 'list')
  const stable = versions.find(v => v.id === expected)
  check(Number.isInteger(stable?.number) && versions.every(v => Number.isInteger(v.number)), 'Invalid version list')
  const pending = versions.filter(v => v.number > stable.number)
  check(!pending.length || pending.length === 1 && pending[0].annotations?.['workers/message'] === message, 'Unrelated pending version')
  unchanged()
  const candidate = pending.length ? pending[0].id :
    run('versions', 'upload', '--message', message).match(/^Worker Version ID:\s*([a-f0-9-]+)\s*$/m)?.[1]
  check(uuid.test(candidate) && view(candidate).annotations?.['workers/message'] === message, 'Check uploaded version')
  unchanged()
  check(status().stable === expected, 'Deployment changed during upload')
  run('versions', 'deploy', candidate + '@100%', '--yes')
  check(status().stable === candidate, 'Deployment unconfirmed')
  return { previous: expected, candidate }
}

if (import.meta.main) {
  process.chdir(fileURLToPath(new URL('../', import.meta.url)))
  try { console.log(main(process.argv.slice(2))) }
  catch (error) {
    console.error(error.constructor === Error && !error.cmd ? error.message : 'Public release failed')
    process.exitCode = 1
  }
}
