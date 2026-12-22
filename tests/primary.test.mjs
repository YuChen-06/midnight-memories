import assert from 'node:assert/strict'
import { randomBytes, randomInt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import primary from '../deploy/primary/worker.js'

const origin = 'https://christmas.ychub.xyz'
const code = '0' + String(randomInt(100_000)).padStart(5, '0')
const wrong = '1' + code.slice(1)
const config = JSON.parse(readFileSync('wrangler.primary.jsonc'))
const post = { method: 'POST', body: code, headers: { Origin: origin, 'Content-Length': '6' } }

function fixture() {
  const calls = []
  const env = {
    PRIMARY_PIN: code,
    SESSION_SECRET: randomBytes(32).toString('hex'),
    PIN_LIMITER: { limit: async () => ({ success: true }) },
    ASSETS: {
      async fetch(request) {
        calls.push(request)
        const video = request.url.endsWith('.mp4')
        const audio = request.url.endsWith('.mp3') || video
        return new Response(audio ? 'abcdefghij' : 'synthetic', { headers: {
          'Content-Length': audio ? '10' : '9', 'Content-Type': video ? 'video/mp4' : audio ? 'audio/mpeg' : 'text/html', 'Cache-Control': 'public, immutable',
        } })
      },
    },
  }
  async function get(path, options) {
    const response = await primary.fetch(new Request(new URL(path, origin), options), env)
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
    assert.match(response.headers.get('Vary'), /Cookie/)
    return response
  }
  return { env, get, calls }
}

test('primary configuration keeps every asset behind the gate and has no public preview or routes', () => {
  assert.equal(config.name, 'christmas-tree-memory-demo')
  assert.equal(config.main, './deploy/primary/worker.js')
  assert.deepEqual(config.assets, { directory: './dist-primary', binding: 'ASSETS', run_worker_first: true })
  assert.equal(config.workers_dev, false)
  assert.equal(config.preview_urls, false)
  assert.equal(config.routes, undefined)
  assert.equal(config.vars, undefined)
  assert.deepEqual(config.secrets.required, ['PRIMARY_PIN', 'SESSION_SECRET'])
  assert.equal(config.ratelimits[0].name, 'PIN_LIMITER')
  assert.deepEqual(config.ratelimits[0].simple, { limit: 8, period: 60 })
})

test('anonymous requests get only a self-contained gate or a denial, never an asset', async () => {
  const { calls, get } = fixture()
  const gate = await get('/')
  assert.equal(gate.status, 200)
  assert.match(gate.headers.get('Content-Security-Policy'), /default-src 'none'; script-src 'nonce-/)
  const html = await gate.text()
  assert.ok(!html.includes(code))
  const title = readFileSync('index.html', 'utf8').match(/<title>(.+?)<\/title>/)[1]
  assert.ok(html.includes('<title>' + title + '</title>') && html.includes('<h1>' + title + '</h1>'))
  assert.doesNotMatch(html, /MIDNIGHT|冬夜来信/)
  assert.match(html, /referrerPolicy: 'same-origin'/)
  assert.doesNotMatch(html, /<canvas|<audio|<script src|<img|hand-v1|assets\/|#fallback/)
  assert.equal(await (await get('/index.html', { method: 'HEAD' })).text(), '')
  for (const path of ['/demo/snowfall.mp3', '/primary-content/content.json', '/primary-content/media/photo.webp',
    '/hand-v1/example.wasm', '/assets/app.js', '/robots.txt',
    '/missing', '/%69ndex.html', '/star.svg']) {
    assert.equal((await get(path, { headers: { Range: 'bytes=0-2' } })).status, 401)
    assert.equal((await get(path, { method: 'HEAD' })).status, 401)
  }
  for (const url of ['http://christmas.ychub.xyz/', 'https://example.workers.dev/']) {
    assert.equal((await get(url)).status, 403)
  }
  assert.equal(calls.length, 0)
})

test('invalid secrets, missing bindings or limiter failure never release assets or set cookies', async () => {
  for (const invalid of [{ PRIMARY_PIN: null }, { PRIMARY_PIN: Number(code) }, { PRIMARY_PIN: code.slice(1) },
    { SESSION_SECRET: 'short' }, { SESSION_SECRET: undefined }, { PIN_LIMITER: undefined }, { ASSETS: undefined }]) {
    const { env, calls, get } = fixture()
    Object.assign(env, invalid)
    assert.equal((await get('/')).status, 503)
    assert.equal((await get('/api/unlock', post)).status, 503)
    assert.equal(calls.length, 0)
  }
  const { env, get } = fixture()
  env.PIN_LIMITER.limit = () => { throw new Error() }
  assert.equal((await get('/api/unlock', post)).status, 503)
  env.PIN_LIMITER.limit = () => ({ success: false })
  const limited = await get('/api/unlock', post)
  assert.equal(limited.status, 429)
  assert.equal(limited.headers.get('Retry-After'), '60')
  assert.ok(!limited.headers.has('Set-Cookie'))
})

test('only exact same-origin POST and six ASCII digits can issue sessions', async () => {
  const { get } = fixture()
  for (const path of ['/api/logout', '/api/unlock']) {
    assert.equal((await get(path)).status, 405)
    assert.equal((await get(path, { method: 'POST' })).status, 403)
    assert.equal((await get(path, { method: 'POST', headers: { Origin: 'https://other.invalid' } })).status, 403)
    assert.equal((await get(path, { method: 'POST', headers: { Origin: 'null' } })).status, 403)
    assert.equal((await get(path + '?query', post)).status, 403)
  }
  for (const [options, expected] of [
    [{ body: wrong }, 401], [{ body: 'invalid!!' }, 400],
    [{ headers: { ...post.headers, 'Content-Type': 'application/json' } }, 415],
    [{ headers: { ...post.headers, 'Content-Length': '10' } }, 400],
    [{ headers: { Origin: origin } }, 400],
  ]) {
    const response = await get('/api/unlock', { ...post, ...options })
    assert.equal(response.status, expected)
    assert.ok(!response.headers.has('Set-Cookie'))
    assert.equal(await response.text(), '')
  }
})

test('session survives refresh, is origin-bound, expires, rejects tampering and clears on logout', async context => {
  const { get, calls, env } = fixture()
  context.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const unlocked = await get('/api/unlock', post)
  assert.equal(unlocked.status, 204)
  const cookie = unlocked.headers.get('Set-Cookie')
  assert.ok(cookie.startsWith('__Host-') && !cookie.includes('Domain=') &&
    cookie.endsWith('; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=1800'))
  const Cookie = cookie.split(';')[0]
  const headers = { Cookie }
  for (const path of ['/', '/', '/assets/app.js']) assert.equal(await (await get(path, { headers })).text(), 'synthetic')
  assert.ok(calls.every(call => !call.headers.has('Cookie')))
  assert.equal((await get('https://localhost:8787/star.svg', { headers })).status, 401)
  assert.equal((await get('/star.svg', { headers: { Cookie: Cookie.replace(/\.[a-f\d]/, '.-') } })).status, 401)
  env.PRIMARY_PIN = wrong
  assert.equal((await get('/star.svg', { headers })).status, 401)
  env.PRIMARY_PIN = code
  const logout = await get('/api/logout', { method: 'POST', headers: { Origin: origin, Cookie } })
  assert.equal(logout.status, 204)
  assert.ok(logout.headers.get('Set-Cookie').endsWith('Max-Age=0'))
  context.mock.timers.tick(1800_000)
  for (const url of ['/star.svg', '/primary-content/content.json', '/primary-content/media/movie.mp4',
    '/read', '/reader-session.js', '/score-2.mp3', '/score.mp3']) {
    assert.equal((await get(url, { headers })).status, 401)
  }
  assert.equal(calls.length, 3)
})

test('authorized audio supports single ranges including suffixes and unsatisfiable ranges', async () => {
  const { get } = fixture()
  const Cookie = (await get('/api/unlock', post)).headers.get('Set-Cookie').split(';')[0]
  for (const [Range, expected, content] of [['bytes=2-4', '2-4', 'cde'], ['bytes=7-', '7-9', 'hij'],
    ['bytes=-2', '8-9', 'ij'], ['bytes=3-14', '3-9', 'defghij'], ['bytes=10-', '*', '']]) {
    const video = await get('/primary-content/media/clip.mp4', { headers: { Cookie, Range } })
    assert.equal(video.status, content ? 206 : 416)
    assert.equal(video.headers.get('Content-Range'), 'bytes ' + expected + '/10')
    if (content) assert.equal(video.headers.get('Content-Type'), 'video/mp4')
    assert.equal(await video.text(), content)
    const response = await get('/demo/snowfall.mp3', { headers: { Cookie, Range } })
    assert.equal(response.status, content ? 206 : 416)
    assert.equal(response.headers.get('Content-Range'), 'bytes ' + expected + '/10')
    assert.equal(await response.text(), content)
  }
})

test('visitor failures leave room for a neighbour while the location still has a ceiling', async () => {
  const { env, get } = fixture()
  const counts = new Map()
  env.PIN_LIMITER.limit = async ({ key }) => {
    assert.ok(!key.includes('192.0.2.'))
    counts.set(key, (counts.get(key) ?? 0) + 1)
    return { success: counts.get(key) <= config.ratelimits[0].simple.limit }
  }
  const attempt = async (client, body) => (await get('/api/unlock', {
    ...post, body, headers: { ...post.headers, 'CF-Connecting-IP': '192.0.2.' + client },
  })).status
  for (let n = 0; n < 4; n++) assert.equal(await attempt(1, wrong), 401)
  assert.equal(await attempt(1, wrong), 429)
  for (const client of [2, 3, 2, 3]) assert.equal(await attempt(client, code), 204)
  assert.equal(await attempt(4, code), 429)
})

test('maintenance recovery serves no assets even with a session', async () => {
  const maintenance = (await import('../deploy/primary/maintenance.js')).default
  const { env, calls, get } = fixture()
  const Cookie = (await get('/api/unlock', post)).headers.get('Set-Cookie').split(';')[0]
  for (const path of ['/', '/read.html', '/demo/snowfall.mp3', '/api/unlock']) {
    const response = await maintenance.fetch(new Request(origin + path, { headers: { Cookie } }), env)
    assert.equal(response.status, 503)
    assert.match(response.headers.get('cache-control'), /no-store/)
    assert.match(await response.text(), /维护/)
  }
  assert.equal(calls.length, 0)
})

test('session time and the score require authorization and expire together', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const { get, env } = fixture()
  const paths = ['/api/session', '/score.mp3', '/score-2.mp3', '/score.json', '/read', '/primary-content/content.json',
    '/primary-content/media/sample.webp', '/primary-content/media/movie.mp4']
  for (const path of paths) assert.equal((await get(path)).status, 401)
  const Cookie = (await get('/api/unlock', post)).headers.get('Set-Cookie').split(';')[0]
  const auth = { headers: { Cookie } }
  env.ASSETS.fetch = async request => request.url.endsWith('.json') ? Response.json({ title: 'Snow' }) :
    new Response('synthetic', { headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': '9' } })
  assert.deepEqual(await (await get(paths[0], auth)).json(), { remaining: 1800, title: 'Snow' })
  t.mock.timers.tick(1200_000)
  assert.equal((await (await get(paths[0], auth)).json()).remaining, 600)
  assert.equal((await get(paths[1], { headers: { Cookie, Range: 'bytes=1-3' } })).status, 206)
  t.mock.timers.tick(600_000)
  for (const path of paths) assert.equal((await get(path, auth)).status, 401)
})

test('staged session advertises a protected album only to an authorized client', async t => {
  globalThis.MM_MEDIA_SIZES = { '/primary-content/content.json': 32 }
  t.after(() => { delete globalThis.MM_MEDIA_SIZES })
  const { default: staged } = await import('../deploy/primary/worker.js?staged')
  const { env, get } = fixture()
  const Cookie = (await get('/api/unlock', post)).headers.get('Set-Cookie').split(';')[0]
  const url = origin + '/api/session'
  env.ASSETS.fetch = async () => new Response(null, { status: 404 })
  assert.equal((await staged.fetch(new Request(url), env)).status, 401)
  const session = await staged.fetch(new Request(url, { headers: { Cookie } }), env)
  assert.equal((await session.json()).album, true)
  assert.equal((await (await get('/api/session', { headers: { Cookie } })).json()).album, undefined)
})
