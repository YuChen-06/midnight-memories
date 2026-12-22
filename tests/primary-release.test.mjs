import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { confirmPin, release } from '../deploy/primary-release.mjs'

const stable = 'aaaaaaaa-1111-2222-3333-aaaaaaaaaaaa'
const candidate = 'bbbbbbbb-1111-2222-3333-bbbbbbbbbbbb'
const maintenance = 'cccccccc-1111-2222-3333-cccccccccccc'
const host = 'christmas.ychub.xyz'
const pin = '012345'

test('Primary accepts only two matching six-digit strings and rejects unexpected arguments', async () => {
  assert.equal(confirmPin(pin, pin), pin)
  for (const value of ['12345', '1234567', '123456789', '１２３４５６', ' 12345']) {
    assert.throws(() => confirmPin(value, value))
  }
  assert.throws(() => confirmPin(pin, '012344'))
  for (const args of [['upload', pin], ['deploy'], ['deploy', candidate], ['rollback'], ['verify', 'bad']]) {
    await assert.rejects(release(args), /npm run deploy:primary/)
  }
})

function fixture(t) {
  const root = process.cwd()
  const dir = mkdtempSync(join(tmpdir(), 'primary-test-'))
  const env = { ...process.env }
  t.after(() => {
    process.chdir(root)
    for (const name of ['SESSION_SECRET', 'CLOUDFLARE_ACCOUNT_ID', 'MM_PRIMARY_SYNTHETIC']) {
      if (env[name] === undefined) delete process.env[name]
      else process.env[name] = env[name]
    }
    rmSync(dir, { recursive: true, force: true })
  })
  delete process.env.SESSION_SECRET
  delete process.env.CLOUDFLARE_ACCOUNT_ID
  process.chdir(dir)
  mkdirSync('node_modules/wrangler', { recursive: true })
  for (const file of ['package.json', 'package-lock.json', 'wrangler.primary.jsonc', 'node_modules/wrangler/package.json']) {
    writeFileSync(file, readFileSync(join(root, file)))
  }
  mkdirSync('deploy/primary', { recursive: true })
  for (const name of ['maintenance.js', 'maintenance.jsonc']) {
    const file = 'deploy/primary/' + name
    writeFileSync(file, readFileSync(join(root, file)))
  }
  const html = '<script src="./assets/index-test.js"></script>'
  mkdirSync('dist-primary/assets', { recursive: true })
  writeFileSync('dist-primary/index.html', html)
  writeFileSync('dist-primary/assets/index-test.js', 'entry')
  const domain = { hostname: host, service: 'christmas-tree-memory-demo', environment: 'production' }
  const state = { active: stable, domain, enabled: false, calls: [], sources: 'source', digest: 'files', prompts: 0 }
  const bindings = ['assets', 'ratelimit', 'secret_text', 'secret_text'].map((type, i) =>
    ({ type, name: ['ASSETS', 'PIN_LIMITER', 'PRIMARY_PIN', 'SESSION_SECRET'][i] }))
  const io = {
    inspect: () => ({ digest: state.digest, sources: state.sources, content: state.content ?? null }),
    pin: async () => { state.prompts++; return pin },
    run(account, ...args) {
      state.calls.push(args)
      if (args.includes('--dry-run')) return ''
      if (args[0] === 'whoami') return JSON.stringify({ loggedIn: true, tokenPermissions: ['workers_scripts:write'], accounts: [{ id: 'a'.repeat(32) }] })
      assert.equal(account, 'a'.repeat(32))
      switch (args.slice(0, 2).join(' ')) {
        case 'auth token': return '{"token":"private-token"}'
        case 'deployments status': return JSON.stringify({ versions: [{ version_id: state.active, percentage: 100 }] })
        case 'versions list': return JSON.stringify([{ id: state.active, number: 1 }])
        case 'versions view': {
          const id = args[2]
          const message = id === candidate ? state.message : id === maintenance ? state.maintenanceLabel : 'Static'
          return JSON.stringify({ id, annotations: { 'workers/message': message },
            resources: { bindings: id === candidate ? bindings : [], script: { handlers: ['fetch'] } } })
        }
        case 'versions upload': {
          assert.ok(args.includes('--strict'))
          if (args.includes('--maintenance-only')) {
            state.maintenanceLabel = args[args.indexOf('--message') + 1]
            return 'Worker Version ID: ' + maintenance
          }
          state.message = args[args.indexOf('--message') + 1]
          state.file = args[args.indexOf('--secrets-file') + 1]
          assert.equal(statSync(state.file).mode & 0o777, 0o600)
          const secrets = JSON.parse(readFileSync(state.file))
          assert.equal(secrets.PRIMARY_PIN, pin)
          assert.match(secrets.SESSION_SECRET, /^[\da-f]{64}$/)
          if (state.fail) throw new Error('upload error')
          return 'private-token\nWorker Version ID: ' + candidate + '\n'
        }
        case 'versions deploy':
          assert.match(args[2], /@100%$/)
          assert.ok(args.includes('--yes'))
          state.active = args[2].split('@')[0]
          return ''
        default: assert.fail('unexpected Wrangler command')
      }
    },
    async request(url, options) {
      assert.equal(options.redirect, 'error')
      const { hostname, pathname } = new URL(url)
      if (hostname === 'api.cloudflare.com') {
        assert.equal(options.headers.Authorization, 'Bearer private-token')
        return Response.json({ success: true, result: pathname.endsWith('/domains') ? [domain] :
          { enabled: state.enabled, previews_enabled: false } })
      }
      assert.equal(hostname, host)
      const headers = { 'Cache-Control': 'private, no-store' }
      if (state.active === maintenance) return new Response(null, { status: 503, headers })
      if (pathname.startsWith('/api/')) {
        const login = pathname.endsWith('/unlock')
        if (login) assert.equal(options.body, pin)
        headers['Set-Cookie'] = '__Host-midnight=private-cookie; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' +
          (login ? 1800 : 0)
        return new Response(null, { status: 204, headers })
      }
      if (options.headers?.Cookie) return new Response(pathname === '/' ? html : 'entry', { headers })
      return pathname === '/' ? new Response('/api/unlock', { headers }) : new Response(null, { status: 401, headers })
    },
  }
  return { state, cli: (...args) => release(args, io) }
}

test('default is read-only, dry-run is offline and mapping, exposure and file drift block upload', async t => {
  const { state, cli } = fixture(t)
  state.enabled = true
  assert.equal((await cli()).stable, stable)
  assert.equal(existsSync('.wrangler'), false)
  assert.ok(state.calls.every(args => !args.includes('upload') && !args.includes('deploy')))
  state.calls.length = 0
  await cli('--dry-run')
  assert.equal(state.calls.length, 3)
  assert.ok(state.calls.every(args => args.includes('--dry-run')))
  await assert.rejects(cli('upload'), /preview URLs/)
  state.enabled = false
  state.sources = 'changed'
  await assert.rejects(cli('upload'), /freeze mismatch/)
  state.sources = 'source'
  state.digest = 'changed'
  await assert.rejects(cli('upload'), /freeze mismatch/)
  state.digest = 'files'
  state.domain.hostname = 'example.invalid'
  await assert.rejects(cli('upload'), /Primary domain/)
  assert.equal(state.prompts, 0)
})

test('staging cleans up secrets, pins the stable version and permits only maintenance rollback', async t => {
  const { state, cli } = fixture(t)
  await cli('dry-run')
  assert.equal((await cli('stage-maintenance')).recovery, maintenance)
  delete process.env.MM_PRIMARY_SYNTHETIC
  await assert.rejects(cli('upload'), /protected audio package/)
  process.env.MM_PRIMARY_SYNTHETIC = '1'
  state.fail = true
  await assert.rejects(cli('upload'), /upload error/)
  assert.ok(!existsSync(state.file))
  state.fail = false
  const uploaded = await cli('upload')
  assert.deepEqual(uploaded, { action: 'upload', candidate, stable })
  assert.equal(state.active, stable)
  assert.ok(!existsSync(state.file))
  await assert.rejects(cli('deploy', candidate, stable), /maintenance Worker/)
  state.active = maintenance
  await assert.rejects(cli('deploy', candidate, maintenance), /stable version/)
  state.active = stable
  await cli('deploy', candidate, maintenance)
  assert.equal(state.active, candidate)
  await assert.rejects(cli('verify', stable), /not live/)
  assert.equal((await cli('verify', candidate)).verified, candidate)
  await assert.rejects(cli('rollback', stable), /maintenance Worker/)
  assert.equal(state.active, candidate)
  await cli('rollback', maintenance)
  assert.equal(state.active, maintenance)
  assert.doesNotMatch(JSON.stringify(state.calls), /private-token|private-cookie|012345/)
})

test('upload and traffic switch both require approval for this exact frozen content', async t => {
  const { state, cli } = fixture(t)
  state.content = { digest: 'approved-media-v2' }
  mkdirSync('.wrangler')
  writeFileSync('.wrangler/primary-freeze.json', JSON.stringify({
    digest: state.digest, sources: state.sources, content: state.content,
  }))
  const previous = process.env.MM_APPROVED_DIGEST
  t.after(() => {
    if (previous === undefined) delete process.env.MM_APPROVED_DIGEST
    else process.env.MM_APPROVED_DIGEST = previous
  })
  process.env.MM_APPROVED_DIGEST = 'approved-media-v1'
  await assert.rejects(cli('upload'), /approval missing/)
  await assert.rejects(cli('deploy', candidate, maintenance), /approval missing/)
  assert.equal(state.calls.length, 0)
})
