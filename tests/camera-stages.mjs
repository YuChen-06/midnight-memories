export function measure() {
  const stages = window.stages = {}
  document.addEventListener('click', event => {
    if (event.isTrusted && event.target.closest('#enable-hand')) {
      stages.click = performance.now()
      stages.inClick = true
    }
  }, true)
  document.addEventListener('click', () => { stages.inClick = false })
  const devices = navigator.mediaDevices
  const capture = devices.getUserMedia.bind(devices)
  devices.getUserMedia = async constraints => {
    stages.camera = performance.now()
    stages.synchronous = stages.inClick
    const stream = await capture(constraints)
    stages.grant = performance.now()
    return stream
  }
  const play = HTMLVideoElement.prototype.play
  HTMLVideoElement.prototype.play = function () {
    if (this.closest('#hand-preview')) {
      this.requestVideoFrameCallback(() => { stages.frame = performance.now() })
    }
    return play.call(this)
  }
  window.Worker = class extends Worker {
    constructor(url, options) {
      stages.worker = performance.now()
      super(url, options)
      this.addEventListener('message', ({ data }) => {
        if (data.type === 'ready') stages.ready = performance.now()
        if (data.type === 'result') stages.result ??= performance.now()
      })
    }
  }
}

export async function recordCamera(context, page, worker, cache) {
  await page.waitForFunction(() => window.stages.result && window.stages.frame, undefined, { timeout: 45000 })
  const s = await page.evaluate(() => window.stages)
  if (!s.synchronous || !(s.camera <= s.worker)) throw new Error('Camera start lost trusted activation')
  const sizes = () => performance.getEntriesByType('resource')
    .filter(entry => entry.name.includes('/hand-v1/'))
    .map(entry => ({ file: new URL(entry.name).pathname.split('/').pop(), bytes: entry.transferSize, body: entry.encodedBodySize }))
  const files = await worker.evaluate(sizes)
  const intent = await page.evaluate(sizes)
  context.diagnostic(JSON.stringify({
    cache, clickToRequestMs: s.camera - s.click, permissionMs: s.grant - s.camera,
    firstPreviewMs: s.frame - s.grant, workerReadyMs: s.ready - s.worker,
    bothToResultMs: s.result - Math.max(s.frame, s.ready), totalMs: s.result - s.click, intent, files,
  }, (_, value) => typeof value === 'number' ? Math.round(value * 10) / 10 : value))
  return files
}
