import {
  AdditiveBlending, CanvasTexture, CatmullRomCurve3, CircleGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  BoxGeometry, MathUtils, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Texture, TubeGeometry,
  Vector3, type PerspectiveCamera,
} from 'three'
import { hangingPrints } from '../../content/manifest.ts'
import type { Manifest, Memory, MemoryGroup } from '../../content/manifest'
import { createPreviews } from './previews.ts'
import { iconPath } from '../../content/icons.ts'
import { attachToRibbon, type RibbonAttachment } from '../ribbon/attachment.ts'

interface Thumbnail {
  material: MeshBasicMaterial
  pending?: HTMLImageElement
  prints: Set<Mesh>
}

function fitPrint(print: Mesh, image?: HTMLImageElement) {
  const frame = print.parent
  if (!frame) return
  const ratio = image ? image.naturalWidth / image.naturalHeight || 1 : print.parent?.userData.memory?.aspectRatio || 1
  if (frame.userData) frame.userData.aspectRatio = ratio
  const width = Math.min(1, ratio)
  const height = Math.min(1, 1 / ratio)
  if (frame.userData.anchor) {
    const paperWidth = width * 1.02
    const paperHeight = height * 1.02
    frame.scale.set(.72 * paperWidth, .72 * paperHeight, .72)
    frame.position.y = -frame.scale.y / 2
    print.scale.set(width / paperWidth, height / paperHeight, 1)
    print.position.set(0, 0, .012)
  } else {
    // Gallery layout owns the frame's world-space aspect ratio. Keep the
    // image almost edge-to-edge so the gallery does not add a second white
    // board around an already corrected derivative.
    print.scale.set(.975, .975, 1)
    print.position.set(0, 0, .012)
  }
}

export function createOrnaments(manifest: Manifest, path: CatmullRomCurve3, progressive = false) {
  const root = new Group()
  const plane = new PlaneGeometry()
  const stock = new PlaneGeometry()
  stock.setAttribute('color', new Float32BufferAttribute([
    .88, .79, .65, .93, .86, .73, .68, .56, .42, .84, .74, .59,
  ], 3))
  const paper = new MeshBasicMaterial({ vertexColors: true })
  const gold = new MeshBasicMaterial({ color: 0xeac076 })
  const clip = new BoxGeometry(1, 1, 1, 1, 4, 1)
  const metal = new MeshStandardMaterial({
    color: 0xffd993, metalness: .48, roughness: .34, emissive: 0x61300b, flatShading: true,
  })
  const vertices = clip.attributes.position
  for (let index = 0; index < vertices.count; index++) {
    const height = vertices.getY(index)
    vertices.setX(index, vertices.getX(index) * (1 - .33 * height))
    if (vertices.getZ(index) > 0) vertices.setZ(index, height === 0 ? .75 : .55 - Math.abs(height))
  }
  const glowGeometry = new CircleGeometry(1, 20)
  const glowColors = new Float32Array(glowGeometry.attributes.position.count * 3)
  glowColors.fill(1, 0, 3)
  glowGeometry.setAttribute('color', new Float32BufferAttribute(glowColors, 3))
  const textures = new Map<string, Thumbnail>()
  const treeMemories = hangingPrints(manifest)
  const retained = new Set(treeMemories.map(memory => memory.thumbnail))

  const uploads = new Set<string>()
  const previews = progressive ? createPreviews(manifest, url => {
    if (textures.has(url)) uploads.add(url)
  }) : undefined

  function bind(entry: Thumbnail, image?: HTMLImageElement) {
    const { material } = entry
    material.map?.dispose()
    if (!image) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 128
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#10283c'
      ctx.fillRect(0, 0, 128, 128)
      ctx.font = '52px sans-serif'
      ctx.fillStyle = '#ffdb8d'
      ctx.textAlign = 'center'
      ctx.fillText('↻', 64, 82)
      material.map = new CanvasTexture(canvas)
    } else material.map = new Texture(image)
    material.map.colorSpace = SRGBColorSpace
    material.map.needsUpdate = true
    material.color.set(0xffffff)
    material.needsUpdate = true
    if (image) {
      for (const print of entry.prints) fitPrint(print, image)
      entry.prints.clear()
    }
  }

  function flush() {
    if (!previews) return
    let count = 0
    for (const url of uploads) {
      uploads.delete(url)
      const entry = textures.get(url)
      const image = previews.ready.get(url)
      if (!entry || (!image && !previews.failed.has(url))) continue
      bind(entry, image)
      if (++count === 5) break
    }
  }

  function thumbnail(url: string) {
    let entry = textures.get(url)
    if (!entry) {
      entry = { material: new MeshBasicMaterial({ color: 0x163755, transparent: true }), prints: new Set() }
      textures.set(url, entry)
    }
    const { material } = entry
    if (entry.pending || material.map) return entry
    if (previews) {
      if (previews.ready.has(url) || previews.failed.has(url)) uploads.add(url)
      return entry
    }
    const image = new Image()
    entry.pending = image
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.onload = image.onerror = event => {
      if (entry.pending !== image) return
      image.onload = image.onerror = null
      entry.pending = undefined
      if (typeof event === 'string' || event.type !== 'load') return
      bind(entry, image)
    }
    image.src = url
    return entry
  }

  function photo(memory: Memory, anchor?: Vector3) {
    const { material, prints } = thumbnail(memory.thumbnail)
    const frame = new Mesh(stock, paper)
    if (anchor) frame.userData.anchor = anchor
    else frame.scale.y = 1.17
    frame.userData.memory = memory
    const image = new Mesh(plane, material)
    image.position.z = .01
    frame.add(image)
    fitPrint(image, material.map?.image as HTMLImageElement | undefined)
    if (!material.map) prints.add(image)
    return frame
  }

  function release() {
    for (const [url, entry] of textures) {
      if (retained.has(url)) {
        for (const print of entry.prints) if (!print.parent?.parent) entry.prints.delete(print)
        continue
      }
      entry.prints.clear()
      if (entry.pending) {
        entry.pending.onload = entry.pending.onerror = null
        entry.pending.removeAttribute('src')
        entry.pending = undefined
      }
      entry.material.map?.dispose()
      entry.material.dispose()
      textures.delete(url)
    }
  }

  function dispose() {
    previews?.dispose()
    uploads.clear()
    retained.clear()
    release()
  }

  function marker(group: MemoryGroup) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 192
    const context = canvas.getContext('2d')!
    context.translate(96, 96)
    context.beginPath()
    context.arc(0, 0, 76, 0, Math.PI * 2)
    context.fillStyle = '#072338'
    context.shadowColor = '#ffc34f'
    context.shadowBlur = 16
    context.fill()
    context.strokeStyle = '#ffdb8d'
    context.lineWidth = 6
    context.stroke()
    context.shadowBlur = 0
    context.scale(4.2, 4.2)
    context.translate(-12, -12)
    context.lineWidth = 1.75
    context.lineJoin = context.lineCap = 'round'
    context.stroke(new Path2D(iconPath(group.icon)))
    const map = new CanvasTexture(canvas)
    map.colorSpace = SRGBColorSpace
    const badge = new Mesh(plane, new MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: false }))
    badge.renderOrder = 3
    badge.userData.group = group
    return badge
  }

  const attachments: RibbonAttachment[] = []
  // Leave the front of the envelope clear along the middle ribbon turn.
  const fullTree = manifest.groups.length === 12 && treeMemories.length >= 12
  const badgeSlots = [.06, .187, .226, .274, .325, .392, .445, .571, .623, .752, .847, .882]
  const markers = manifest.groups.map((group, index) => {
    const badge = marker(group)
    const ratio = index / Math.max(1, manifest.groups.length - 1)
    const fraction = fullTree ? badgeSlots[index] : .077 + .817 * ratio - .08 * Math.exp(-((ratio - .55) ** 2) / .04)
    attachments.push(attachToRibbon(path, fraction, badge.position))
    root.add(badge)
    return badge
  })
  const anchors = fullTree ? [
    [.114, .17], [.198, .18], [.259, .44], [.176, .47], [.555, .33], [.627, .43],
    [.678, .26], [.594, .27], [.799, .27], [.835, .27], [.891, .3], [.93, .27],
  ] : [
    [.135, .23], [.276, .16], [.323, .16], [.414, .33], [.537, .19],
    [.584, .28], [.635, .28], [.667, .31], [.806, .34], [.949, .25],
  ]
  const ornaments = treeMemories.map((memory, index) => {
    const slot = index * (anchors.length - 1) / Math.max(1, treeMemories.length - 1)
    const start = Math.floor(slot)
    const [fraction, length] = anchors[start].map((value, axis) =>
      MathUtils.lerp(value, anchors[Math.ceil(slot)][axis], slot - start))
    const hanger = new Group()
    attachments.push(attachToRibbon(path, fraction, hanger.position))
    const rest = hanger.position.clone()
    const offset = rest.clone().setY(0)
    const reach = Math.min(.82 + .1 * Math.sin(index * 2.1), 3.98 - offset.length())
    offset.setLength(Math.max(0, reach)).setY(-length)
    const frame = photo(memory, hanger.position)
    const clasp = new Mesh(clip, metal)
    const claspGlow = new Mesh(glowGeometry, new MeshBasicMaterial({
      color: 0xffd27d, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending,
    }))
    const cord = new CatmullRomCurve3([new Vector3(), offset.clone().multiplyScalar(.54)
      .setY(-length * .25), offset])
    const thread = new Mesh(new TubeGeometry(cord, 12, .007, 5), gold)
    clasp.scale.set(.078, .123, .055)
    clasp.position.z = .023
    clasp.rotation.y = -.22
    claspGlow.position.set(0, 0, .025)
    claspGlow.scale.setScalar(.16)
    const pendulum = new Group()
    pendulum.position.copy(offset)
    pendulum.add(frame, clasp, claspGlow)
    hanger.add(thread, pendulum)
    root.add(hanger)
    return { hanger, rest, frame, pendulum, clasp, claspGlow, lift: 0, swing: 0, velocity: 0 }
  })
  const direction = new Vector3()
  const hits = [...markers, ...ornaments.map(item => item.frame)]

  function update(
    camera: PerspectiveCamera,
    time: number,
    hovered: Mesh | undefined,
    active?: MemoryGroup,
    reduced = false,
    delta = 0,
  ) {
    camera.getWorldDirection(direction)
    for (const updateAttachment of attachments) updateAttachment()
    for (const badge of markers) {
      const selected = active === badge.userData.group
      badge.quaternion.copy(camera.quaternion)
      badge.scale.setScalar((selected ? .62 : hovered === badge ? .56 : .46) * (active ? 1.25 : 1))
      badge.material.color.setScalar(selected || hovered === badge ? 1.55 : 1)
      badge.material.opacity = active && !selected && hovered !== badge ? .84 : 1
    }
    ornaments.forEach((ornament, index) => {
      const { hanger, frame, pendulum, clasp, claspGlow } = ornament
      hanger.visible = !active
      const target = frame === hovered ? 1 : 0
      const focus = reduced ? target : MathUtils.damp(ornament.lift, target, 12, delta)
      ornament.lift = focus
      pendulum.quaternion.copy(camera.quaternion)
      const tilt = .17 * Math.cos(2.45 * index)
      if (reduced) {
        ornament.velocity = ornament.swing = 0
      } else {
        const step = Math.min(.08, delta)
        const drift = (hanger.position.x - ornament.rest.x) * direction.z - (hanger.position.z - ornament.rest.z) * direction.x
        const breeze = .036 * Math.sin(time * .73 + index) + drift * .85
        ornament.velocity += (breeze - tilt * .65 * focus - ornament.swing) * 28 * step
        ornament.velocity *= Math.exp(-6 * step)
        ornament.swing += ornament.velocity * step
      }
      pendulum.rotateZ(tilt + ornament.swing)
      pendulum.rotateX(reduced ? 0 : -.09 * focus)
      const depth = direction.dot(hanger.position)
      const shimmer = reduced ? 1 : .82 + .18 * Math.sin(time * 2.4 + index)
      const base = Math.max(.64, 1 - Math.max(0, depth) * .18)
      pendulum.scale.setScalar(MathUtils.lerp(base, 1.13, focus))
      clasp.scale.set(.078 * (1 + focus * .12), .123 * (1 + focus * .12), .055)
      claspGlow.material.opacity = focus * (.24 + .12 * shimmer)
      claspGlow.scale.setScalar(.16 + focus * (.08 + .025 * shimmer))
    })
  }
  function find(memory: Memory) {
    return ornaments.find(item => item.frame.userData.memory?.id === memory.id)?.frame
  }
  function preview(memory: Memory): HTMLImageElement | undefined {
    const image = previews?.ready.get(memory.thumbnail) ?? textures.get(memory.thumbnail)?.material.map?.image
    return image instanceof HTMLImageElement ? image : undefined
  }
  return { root, photo, markers, previews, flush, hits, update, find, preview, release, dispose }
}
