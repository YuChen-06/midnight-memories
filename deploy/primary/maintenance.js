// Recovery target for the first migration from an ungated static Worker.
export default {
  fetch(request) {
    return new Response(request.method === 'HEAD' ? null : '冬夜来信正在维护，请稍后重试。', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
        'Permissions-Policy': 'camera=(), microphone=()',
        'Retry-After': '120',
      },
    })
  },
}
