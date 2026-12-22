import { gate } from './gate.js'

const cookieName = '__Host-midnight'
const lifetime = 30 * 60
const digits = /^[0-9]{6}$/
const pinLength = 6
const encoder = new TextEncoder()
const encode = value => encoder.encode(value)

function protect(response) {
  const result = new Response(response.body, response)
  result.headers.set('Cache-Control', 'private, no-store')
  result.headers.set('X-Robots-Tag', 'noindex, noarchive')
  result.headers.set('X-Content-Type-Options', 'nosniff')
  result.headers.set('X-Frame-Options', 'DENY')
  result.headers.set('Referrer-Policy', 'no-referrer')
  result.headers.set('Cross-Origin-Resource-Policy', 'same-origin')
  result.headers.append('Vary', 'Cookie')
  return result
}

function status(code, headers) {
  return new Response(null, { status: code, headers })
}

function session(value, age) {
  return status(204, {
    'Set-Cookie': `${cookieName}=${value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`,
  })
}

function keyFor(env) {
  return crypto.subtle.importKey('raw', encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' },
    false, ['sign', 'verify'])
}

async function unlock(request, env, origin) {
  if (!/^text\/plain(?:;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type'))) return status(415)
  if (request.headers.get('Content-Length') !== String(pinLength) || request.headers.has('Content-Encoding')) return status(400)
  const key = await keyFor(env)
  const address = request.headers.get('CF-Connecting-IP')
  const limited = () => status(429, { 'Retry-After': '60' })
  const allow = async bucket => (await env.PIN_LIMITER.limit({ key: bucket })).success === true
  // Failed guesses cost two visitor units. Keep the independent shared ceiling
  // before verification even if a client changes networks.
  let visitor
  if (address) {
    const tag = await crypto.subtle.sign('HMAC', key, encode('visitor:' + address))
    visitor = 'visitor:' + btoa(String.fromCharCode(...new Uint8Array(tag)))
    if (!await allow(visitor)) return limited()
  }
  if (!await allow('primary-unlock')) return limited()
  const entry = await request.text()
  const expected = await crypto.subtle.sign('HMAC', key, encode(env.PRIMARY_PIN))
  if (!digits.test(entry) || !await crypto.subtle.verify('HMAC', key, expected, encode(entry))) {
    if (visitor) await allow(visitor)
    return status(digits.test(entry) ? 401 : 400)
  }
  const payload = `${Math.floor(Date.now() / 1000) + lifetime}.${crypto.randomUUID()}`
  const signature = await crypto.subtle.sign('HMAC', key, encode(`${origin}:${env.PRIMARY_PIN}:${payload}`))
  return session(`${payload}.${btoa(String.fromCharCode(...new Uint8Array(signature)))}`, lifetime)
}

async function authorized(request, env, origin) {
  const value = request.headers.get('Cookie')?.split(/;\s*/).find(part => part.startsWith(cookieName + '='))
  if (!value) return false
  const match = /^(\d{10})\.([a-f0-9-]{36})\.([A-Za-z0-9+/]{43}=)$/.exec(value.slice(cookieName.length + 1))
  if (!match) return false
  const [, expires, id, signature] = match
  const remaining = Number(expires) - Math.floor(Date.now() / 1000)
  if (remaining <= 0 || remaining > lifetime) return false
  const bytes = Uint8Array.from(atob(signature), char => char.charCodeAt(0))
  const verified = await crypto.subtle.verify('HMAC', await keyFor(env), bytes, encode(`${origin}:${env.PRIMARY_PIN}:${expires}.${id}`))
  return verified && remaining
}

// The release command sets this define only alongside a frozen content package.
const sizes = typeof MM_MEDIA_SIZES === 'undefined' ? {} : MM_MEDIA_SIZES
const hasAlbum = !!sizes['/primary-content/content.json']

function sliceStream(body, start, end) {
  const reader = body.getReader()
  let offset = 0
  const stream = new ReadableStream({
    async pull(controller) {
      while (offset <= end) {
        const { done, value } = await reader.read()
        if (done) throw new Error('Incomplete asset')
        const from = offset
        offset += value.byteLength
        if (offset <= start) continue
        controller.enqueue(value.subarray(Math.max(0, start - from), end + 1 - from))
        if (offset > end) {
          controller.close()
          await reader.cancel()
        }
        return
      }
    },
    cancel(reason) { return reader.cancel(reason) },
  })
  // Workers derive Content-Length from the stream, ignoring a manually supplied header.
  if (typeof FixedLengthStream === 'undefined') return stream
  const pipe = new FixedLengthStream(end - start + 1)
  stream.pipeTo(pipe.writable).catch(() => {})
  return pipe.readable
}

async function asset(request, env) {
  const headers = new Headers(request.headers)
  headers.delete('Cookie')
  headers.delete('Authorization')
  const read = () => env.ASSETS.fetch(new Request(request, { headers }))
  let response = await read()
  const known = sizes[new URL(request.url).pathname]
  if (request.method === 'HEAD' && known && response.status === 200) {
    const result = new Response(null, response)
    result.headers.set('Content-Length', String(known))
    return result
  }
  const range = headers.get('Range')
  if (!range || request.method !== 'GET' || response.status !== 200 ||
      !/^(?:audio|video)\//.test(response.headers.get('Content-Type')) || response.headers.has('Content-Encoding')) return response
  const match = /^bytes=(\d*)-(\d*)$/.exec(range)
  if (!match || (!match[1] && !match[2])) return response
  let size = Number(response.headers.get('Content-Length')) || known
  // Local Assets may omit size. Count without retaining chunks for unstaged builds.
  if (!size && response.body) {
    size = 0
    for await (const chunk of response.body) size += chunk.byteLength
    response = await read()
    if (response.status !== 200) return response
  }
  if (!Number.isSafeInteger(size) || size < 1 || !response.body) return response
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
  if (start > end) {
    await response.body.cancel()
    return status(416, { 'Content-Range': `bytes */${size}` })
  }
  const partial = new Headers(response.headers)
  partial.set('Accept-Ranges', 'bytes')
  partial.set('Content-Range', `bytes ${start}-${end}/${size}`)
  partial.set('Content-Length', String(end - start + 1))
  return new Response(sliceStream(response.body, start, end), { status: 206, headers: partial })
}

async function route(request, env) {
  const { origin, pathname, search } = new URL(request.url)
  if (origin !== 'https://christmas.ychub.xyz' && !/^https:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
    return status(403)
  }
  const api = pathname === '/api/unlock' || pathname === '/api/logout'
  if (api) {
    if (request.method !== 'POST') return status(405, { Allow: 'POST' })
    if (search || request.headers.get('Origin') !== origin) return status(403)
    if (pathname === '/api/logout') return session('', 0)
  }
  if (typeof env.PRIMARY_PIN !== 'string' || !digits.test(env.PRIMARY_PIN) ||
      typeof env.SESSION_SECRET !== 'string' || !/^[a-f0-9]{64}$/i.test(env.SESSION_SECRET) ||
      typeof env.PIN_LIMITER?.limit !== 'function' || typeof env.ASSETS?.fetch !== 'function') return status(503)
  if (api) return unlock(request, env, origin)
  if (!['GET', 'HEAD'].includes(request.method)) return status(405, { Allow: 'GET, HEAD' })
  const remaining = await authorized(request, env, origin)
  if (remaining && pathname === '/api/session') {
    const sessionInfo = hasAlbum ? { remaining, album: true } : { remaining }
    const info = await env.ASSETS.fetch(new Request(origin + '/score.json'))
    if (info.status === 404) return Response.json(sessionInfo)
    if (!info.ok) return status(503)
    const { title, nextTitle } = await info.json()
    return Response.json({ ...sessionInfo, title, nextTitle })
  }
  if (remaining) return asset(request, env)
  if (pathname !== '/' && pathname !== '/index.html') return status(401)
  return gate(request.method)
}

export default {
  async fetch(request, env) {
    try {
      return protect(await route(request, env))
    } catch {
      return protect(status(503))
    }
  },
}
