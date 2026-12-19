// A small, stationary displacement map. No scene pixels enter this canvas.
function edgeMap(width: number, height: number, radius: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const image = ctx.createImageData(width, height)
  const r = Math.min(radius, width / 2, height / 2)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x + .5, v = y + .5
      const dx = u - Math.max(r, Math.min(width - r, u))
      const dy = v - Math.max(r, Math.min(height - r, v))
      const length = Math.hypot(dx, dy)
      const depth = Math.max(0, Math.min(1, (r - length) / 9))
      const bend = length ? Math.sin(depth * Math.PI) / length : 0
      const i = (y * width + x) * 4
      image.data[i] = 128 - 116 * dx * bend
      image.data[i + 1] = 128 - 116 * dy * bend
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL()
}

export function mountLenses() {
  // Only Blink was verified with the line target. Other engines use the CSS surface.
  if (!('chrome' in window) || !CSS.supports('backdrop-filter', 'url(#edge)')) return
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none'
  document.body.append(svg)
  const cleanups = [...document.querySelectorAll<HTMLElement>('.music-player, .tools')].map((node, index) => {
    const filter = document.createElementNS(svg.namespaceURI!, 'filter')
    const id = 'glass-edge-' + index
    filter.id = id
    filter.setAttribute('color-interpolation-filters', 'sRGB')
    filter.setAttribute('x', '0')
    filter.setAttribute('y', '0')
    filter.setAttribute('width', '100%')
    filter.setAttribute('height', '100%')
    filter.innerHTML = '<feImage width="100%" height="100%" preserveAspectRatio="none" result="normals"/><feDisplacementMap in="SourceGraphic" in2="normals" scale="8" xChannelSelector="R" yChannelSelector="G"/>'
    svg.append(filter)
    let timer: number
    const observer = new ResizeObserver(() => {
      clearTimeout(timer)
      // Wait for the capsule to settle. Dragging changes only its transform.
      timer = window.setTimeout(() => {
        const w = node.offsetWidth, h = node.offsetHeight
        if (!w || !h || w > 360 || h > 200) return
        const map = edgeMap(w, h, parseFloat(getComputedStyle(node).borderTopLeftRadius))
        if (!map) return
        filter.firstElementChild!.setAttribute('href', map)
        node.style.setProperty('--lens', 'url(#' + id + ')')
      }, 90)
    })
    observer.observe(node)
    return () => {
      observer.disconnect()
      clearTimeout(timer)
      node.style.removeProperty('--lens')
    }
  })
  return () => {
    cleanups.forEach(cleanup => cleanup())
    svg.remove()
  }
}
