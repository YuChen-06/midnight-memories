// Only the public HTML and three reviewed synthetic streams enter this Worker.
export const lengths = new Map([
  ['/demo/snowfall.mp3', 288705], ['/demo/03.mp4', 514874], ['/demo/06.mp4', 775741],
])

function partial(body, start, length) {
  const reader = body.getReader()
  let skip = start
  let left = length
  const stream = new ReadableStream({
    async pull(controller) {
      while (left) {
        const { value, done } = await reader.read()
        if (done) throw new Error('Incomplete public media')
        if (value.length <= skip) {
          skip -= value.length
          continue
        }
        const chunk = value.subarray(skip, skip + left)
        skip = 0
        controller.enqueue(chunk)
        left -= chunk.length
        if (!left) {
          controller.close()
          await reader.cancel()
        }
        return
      }
    },
    cancel(reason) { return reader.cancel(reason) },
  })
  if (typeof FixedLengthStream === 'undefined') return stream
  const pipe = new FixedLengthStream(length)
  stream.pipeTo(pipe.writable).catch(() => {})
  return pipe.readable
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const size = lengths.get(url.pathname)
    const headers = new Headers(request.headers)
    headers.delete('Cookie')
    headers.delete('Authorization')
    const res = await env.ASSETS.fetch(new Request(request, { headers }))
    if (res.status !== 200) return res
    const out = new Headers(res.headers)
    if (out.get('Content-Type')?.startsWith('text/html')) {
      out.set('Content-Security-Policy', "script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'")
      out.set('Cache-Control', 'public, max-age=0, must-revalidate, no-transform')
      return new Response(res.body, { headers: out })
    }
    if (!size || res.headers.has('Content-Encoding')) return res
    out.set('Accept-Ranges', 'bytes')
    out.set('Content-Length', String(size))
    const match = /^bytes=(\d*)-(\d*)$/.exec(headers.get('Range') ?? '')
    if (request.method !== 'GET' || !match || !(match[1] || match[2]) || headers.has('If-Range')) {
      return new Response(res.body, { headers: out })
    }
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
    const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
    if (start > end) {
      await res.body.cancel()
      return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } })
    }
    const length = end - start + 1
    out.set('Content-Range', `bytes ${start}-${end}/${size}`)
    out.set('Content-Length', String(length))
    return new Response(partial(res.body, start, length), { status: 206, headers: out })
  },
}
