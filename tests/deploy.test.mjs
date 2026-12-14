import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { get } from 'node:https'
import { dirname, resolve } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import missing from '../deploy/missing.js'

test('personal and synthetic preview Workers use separate assets and uncached misses', () => {
  for (const mode of ['sample', 'personal']) {
    const config = JSON.parse(readFileSync(`wrangler.${mode}.jsonc`, 'utf8'))
    assert.equal(config.assets.directory, `./dist-${mode}`)
    assert.equal(config.name, 'christmas-tree-memory-personal')
    assert.equal(config.main, './deploy/missing.js')
    assert.equal(config.routes, undefined)
  }
  const response = missing.fetch()
  assert.equal(response.status, 404)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
})

const root = '/var/www/christmas-tree-memory'
const host = 'vps.internal'
const personalHost = 'personal.internal'
const html = '<meta name="robots" content="noindex, nofollow, noarchive"><script src="/assets/index-Ab_-1234.js"></script>'
const robots = 'User-agent: *\nDisallow: /\n'
const read = path => readFileSync(new URL(`../deploy/${path}`, import.meta.url), 'utf8')

function personalDigest(directory) {
  return execFileSync('bash', ['-c',
    'cd "$1/dist-personal"; find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -d " " -f1',
    'bash', directory], { encoding: 'utf8' }).trim()
}

function writePersonalDigest(directory) {
  writeFileSync(`${directory}/.ctm-personal.sha256`, `${personalDigest(directory)}\n`)
}

function fixture(context) {
  const directory = mkdtempSync(resolve('tests/deploy-'))
  context.after(() => rmSync(directory, { recursive: true, force: true }))
  const dist = `${directory}/dist-personal`
  mkdirSync(`${dist}/assets`, { recursive: true })
  writeFileSync(`${dist}/index.html`, html)
  writeFileSync(`${dist}/robots.txt`, robots)
  writeFileSync(`${dist}/assets/index-Ab_-1234.js`, 'entry')
  writePersonalDigest(directory)
  return { directory, dist }
}

test('personal tar staging, atomic activation and rollback fail closed', context => {
  const { directory, dist } = fixture(context)
  const scripts = `${directory}/deploy/scripts`
  const server = `${directory}/origin`
  mkdirSync(scripts, { recursive: true })
  mkdirSync(`${server}/releases`, { recursive: true })
  for (const file of ['deploy-vps.sh.example', 'rollback-vps.sh.example', 'vps-common.sh']) {
    writeFileSync(`${scripts}/${file}`, read(`scripts/${file}`).replaceAll(root, server))
  }
  function stub(name, body) {
    writeFileSync(`${directory}/${name}`, `#!/bin/bash\nset -eu\n${body}\n`, { mode: 0o700 })
  }
  stub('ssh', `[[ "$*" == '-T -o BatchMode=yes -o StrictHostKeyChecking=yes test-alias '* ]]
    shift 6
    echo called >> "$ORIGIN/ssh.log"
    exec bash -c "$*"`)
  stub('hostname', 'echo test-os')
  stub('tar', `echo called >> "$ORIGIN/tar.log"
    exec /usr/bin/tar "$@"`)
  stub('sudo', '[[ $* == "-n nginx -t" && -z \${BAD_CONFIG:-} ]]')
  stub('curl', `[[ "$*" == *'--resolve ${host}:443:127.0.0.1 https://${host}/'* ]]
    cd "$ORIGIN"
    case "$*" in
      *assets/missing.js*)
        echo 'X-Robots-Tag: noindex'
        if [[ -n \${BAD_404:-} && -L current ]]; then echo 200; else echo 404; fi
        exit ;;
      *assets/index*) cat current/assets/index-Ab_-1234.js ;;
      *robots.txt*) cat current/robots.txt ;;
      *) if [[ -n \${STALE:-} ]]; then echo stale; else cat current/index.html; fi ;;
    esac
    printf 200`)
  function run(action, extra = {}, success = false) {
    const args = action === 'rollback' ? ['rollback-vps.sh.example'] : ['deploy-vps.sh.example', action]
    const result = spawnSync('bash', args, {
      cwd: scripts, encoding: 'utf8',
      env: {
        PATH: `${directory}:${dirname(process.execPath)}:/usr/bin:/bin`, ORIGIN: server, VPS_TARGET: 'test-alias',
        VPS_HOSTNAME: host, VPS_OS_HOSTNAME: 'test-os', PERSONAL_HOSTNAME: personalHost, ...extra,
      },
    })
    assert.equal(result.status === 0, success, `${action}: ${result.stdout}${result.stderr}`)
    return result.stdout
  }
  const stage = () => run('stage', {}, true).match(/Staged release: (.+)/)[1]
  for (const env of [{ VPS_TARGET: '' }, { VPS_HOSTNAME: '' }, { VPS_OS_HOSTNAME: '' },
    { PERSONAL_HOSTNAME: '' }, { VPS_HOSTNAME: personalHost },
    { VPS_HOSTNAME: 'confirmed-vps.example' }, { VPS_TARGET: '-oProxyCommand' }]) run('stage', env)
  rmSync(`${directory}/.ctm-personal.sha256`)
  run('stage')
  writePersonalDigest(directory)
  run('rollback', { PREVIOUS: `${server}/releases/../x` })
  writeFileSync(`${dist}/index.html`, 'demo')
  run('stage')
  writeFileSync(`${dist}/index.html`, html)
  writeFileSync(`${dist}/robots.txt`, 'Disallow: /private')
  run('stage')
  writeFileSync(`${dist}/robots.txt`, robots)
  symlinkSync('index.html', `${dist}/link`)
  run('stage')
  rmSync(`${dist}/link`)
  assert.ok(!existsSync(`${server}/ssh.log`))
  run('stage', { VPS_OS_HOSTNAME: host })
  assert.ok(!existsSync(`${server}/tar.log`))
  const first = stage()
  const current = `${server}/current`
  assert.ok(!existsSync(current))
  run('activate', { STAGED: first, BAD_CONFIG: '1' })
  assert.ok(!existsSync(current))
  run('activate', { STAGED: first, BAD_404: '1' })
  assert.ok(!existsSync(current))
  run('activate', { STAGED: first }, true)
  assert.equal(readlinkSync(current), first)
  writeFileSync(`${dist}/index.html`, `${html}updated`)
  writePersonalDigest(directory)
  const second = stage()
  writeFileSync(`${dist}/robots.txt`, `${robots}\n`)
  run('activate', { STAGED: second })
  assert.equal(readlinkSync(current), first)
  writeFileSync(`${dist}/robots.txt`, robots)
  run('activate', { STAGED: second, STALE: '1' })
  assert.equal(readlinkSync(current), first)
  run('activate', { STAGED: second }, true)
  run('rollback', { PREVIOUS: first, STALE: '1' })
  assert.equal(readlinkSync(current), second)
  run('rollback', { PREVIOUS: first }, true)
  assert.equal(readlinkSync(current), first)
  writeFileSync(`${second}/assets/index-Ab_-1234.js`, 'tampered')
  run('activate', { STAGED: second })
  assert.equal(readlinkSync(current), first)
})

test('personal Cloudflare release verifies the frozen artifact and mapping offline', context => {
  const { directory, dist } = fixture(context)
  mkdirSync(`${directory}/deploy/scripts`, { recursive: true })
  mkdirSync(`${directory}/node_modules/.bin`, { recursive: true })
  writeFileSync(`${directory}/deploy/cloudflare.sh`, read('cloudflare.sh'), { mode: 0o700 })
  writeFileSync(`${directory}/deploy/scripts/vps-common.sh`, read('scripts/vps-common.sh'))
  writeFileSync(`${directory}/wrangler.personal.jsonc`,
    readFileSync(new URL('../wrangler.personal.jsonc', import.meta.url)))
  writeFileSync(`${directory}/git`, '#!/bin/bash\nprintf deadbee\n', { mode: 0o700 })
  writeFileSync(`${directory}/curl`, '#!/bin/bash\ncat "$ORIGIN/dist-personal/index.html"\n', { mode: 0o700 })
  writeFileSync(`${directory}/node_modules/.bin/wrangler`, `#!/bin/bash
set -eu
printf '%s\n' "$*" >> "$ORIGIN/wrangler.log"
case "$1 $2" in
  "whoami --json") printf '{"accounts":[{}]}' ;;
  "auth token") printf '{"token":"offline"}' ;;
  "versions upload") printf 'Worker Version ID: 01234567-89ab-cdef-0123-456789abcdef\n' ;;
esac
`, { mode: 0o700 })
  writeFileSync(`${directory}/fetch.cjs`, `const { appendFileSync } = require('node:fs')
globalThis.fetch = async () => {
  appendFileSync(\`${directory}/wrangler.log\`, 'mapping\\n')
  const mapped = process.env.MAPPING === 'yes'
  return {
    ok: mapped,
    async json() {
      return {
        result: mapped
          ? [{ hostname: process.env.PERSONAL_HOSTNAME, service: 'christmas-tree-memory-personal' }]
          : [],
      }
    },
  }
}
`)
  const run = mapping => spawnSync('bash', ['deploy/cloudflare.sh'], {
    cwd: directory, encoding: 'utf8',
    env: {
      PATH: `${directory}:${dirname(process.execPath)}:/usr/bin:/bin`, ORIGIN: directory,
      PERSONAL_HOSTNAME: personalHost, MAPPING: mapping,
      NODE_OPTIONS: `--require=${directory}/fetch.cjs`,
    },
  })
  rmSync(`${directory}/wrangler.log`, { force: true })
  assert.notEqual(run('no').status, 0)
  assert.ok(!existsSync(`${directory}/wrangler.log`) ||
    !readFileSync(`${directory}/wrangler.log`, 'utf8').includes('versions upload'))
  rmSync(`${directory}/wrangler.log`, { force: true })
  const success = run('yes')
  assert.equal(success.status, 0, `${success.stdout}${success.stderr}`)
  const log = readFileSync(`${directory}/wrangler.log`, 'utf8').trim().split('\n')
  assert.ok(log.indexOf('mapping') < log.findIndex(line => line.startsWith('versions upload')))
  writeFileSync(`${dist}/index.html`, 'sample')
  rmSync(`${directory}/wrangler.log`, { force: true })
  assert.notEqual(run('yes').status, 0)
  assert.ok(!existsSync(`${directory}/wrangler.log`))
})

const nginx = process.env.NGINX_BINARY
test('isolated Nginx serves the personal HTTPS cache and 404 policies', {
  skip: !nginx && 'Set NGINX_BINARY to an isolated nginx executable',
}, async context => {
  const { directory, dist } = fixture(context)
  const socketPath = `${directory}/nginx.sock`
  const cert = `${directory}/fullchain.pem`
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', `/CN=${host}`, '-addext', `subjectAltName=DNS:${host}`,
    '-keyout', `${directory}/privkey.pem`, '-out', cert], { stdio: 'ignore' })
  const config = read('nginx/christmas-tree-memory.conf.example')
    .replace('listen 443 ssl', `listen unix:${socketPath} ssl`)
    .replaceAll('/etc/letsencrypt/live/christmas-tree-memory.example.com', directory)
    .replace('christmas-tree-memory.example.com', host)
    .replace(`${root}/current`, dist)
  writeFileSync(`${directory}/nginx.conf`, `
    daemon off;
    master_process off;
    pid nginx.pid;
    events {}
    http {
      access_log off;
      client_body_temp_path body;
      proxy_temp_path proxy;
      fastcgi_temp_path fastcgi;
      uwsgi_temp_path uwsgi;
      scgi_temp_path scgi;
      ${config}
    }`)
  const args = ['-p', `${directory}/`, '-c', 'nginx.conf', '-e', 'stderr']
  execFileSync(nginx, [...args, '-t'], { stdio: 'pipe' })
  const child = spawn(nginx, args)
  context.after(async () => {
    if (child.exitCode === null && child.kill()) await once(child, 'exit')
  })
  for (let attempt = 0; attempt < 100 && !existsSync(socketPath); attempt++) await delay(10)
  const ca = readFileSync(cert)
  async function check(path, status, policy) {
    const [response] = await once(get({ socketPath, host, path, ca, agent: false }), 'response')
    response.resume()
    assert.equal(response.statusCode, status, path)
    assert.match(response.headers['x-robots-tag'], /noindex/)
    assert.equal(response.headers['cache-control'], policy, path)
  }
  for (const folder of ['media', 'versioned']) mkdirSync(`${dist}/${folder}`)
  for (const [age, paths] of [
    [31536000, ['assets/app-ab_-C123.js', 'assets/app-1234_-ab.css', 'assets/font-1234abcd.woff',
      'assets/font-1234abcd.woff2', 'versioned/_-abcdef.webp', 'versioned/abc123_-.mp4']],
    [86400, ['media/_-abcdef.webp', 'media/music.mp3', 'midnight.webp', 'star.svg']],
    [300, ['manifest.json', 'manifest-v1.json']],
    [0, ['index.html', 'assets/plain.js', 'assets/app-123456789.css', 'versioned/photo.webp']],
  ]) {
    for (const path of paths) {
      writeFileSync(`${dist}/${path}`, 'test')
      await check(`/${path}`, 200, `public, max-age=${age}, ${age === 31536000 ? 'immutable' : 'must-revalidate'}`)
    }
  }
  await check('/', 200, 'public, max-age=0, must-revalidate')
  writeFileSync(`${dist}/_headers`, 'private')
  for (const path of ['/_headers', '/api/test', '/missing.js', '/assets/missing.js',
    '/assets/missing-Ab_-1234.js', '/versioned/12345678.webp']) await check(path, 404)
})
