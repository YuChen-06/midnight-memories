import {
  AdditiveBlending, CanvasTexture, CatmullRomCurve3, CircleGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  BoxGeometry, MathUtils, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Texture, TubeGeometry,
  Vector3, type PerspectiveCamera,
} from 'three'
import type { Manifest, Memory, MemoryGroup } from '../../content/manifest'
import { iconPath } from '../../content/icons.ts'
import { attachToRibbon, type RibbonAttachment } from '../ribbon/attachment.ts'

interface Thumbnail {
  material: MeshBasicMaterial
  pending?: HTMLImageElement
  prints: Set<Mesh>
}

function fitPrint(print: Mesh, image: HTMLImageElement) {
  const ratio = image.naturalWidth / image.naturalHeight || 1
  print.scale.set(.88 * Math.min(1, ratio), .88 / 1.17 * Math.min(1, 1 / ratio), 1)
}

export function createOrnaments(manifest: Manifest, path: CatmullRomCurve3) {
  const root = new Group()
  const plane = new PlaneGeometry()
  const stock = new PlaneGeometry()
  stock.setAttribute('color', new Float32BufferAttribute([
    .98, .93, .83, 1, .97, .91, .85, .77, .64, .97, .9, .79,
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
  const featured = manifest.memories.filter(memory => memory.featured)
  const retained = new Set(featured.map(memory => memory.thumbnail))

  function thumbnail(url: string) {
    let entry = textures.get(url)
    if (!entry) {
      entry = { material: new MeshBasicMaterial({ color: 0x163755, transparent: true }), prints: new Set() }
      textures.set(url, entry)
    }
    const { material } = entry
    if (entry.pending || material.map) return entry
    const image = new Image()
    entry.pending = image
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.onload = image.onerror = event => {
      if (entry.pending !== image) return
      image.onload = image.onerror = null
      entry.pending = undefined
      if (typeof event === 'string' || event.type !== 'load') return
      material.map = new Texture(image)
      material.map.colorSpace = SRGBColorSpace
      material.map.needsUpdate = true
      material.color.set(0xffffff)
      material.needsUpdate = true
      for (const print of entry.prints) fitPrint(print, image)
      entry.prints.clear()
    }
    image.src = url
    return entry
  }

  function photo(memory: Memory) {
    const { material, prints } = thumbnail(memory.thumbnail)
    const frame = new Mesh(stock, paper)
    frame.scale.y = 1.17
    const image = new Mesh(plane, material)
    image.scale.set(.88, .88 / 1.17, 1)
    if (material.map) fitPrint(image, material.map.image as HTMLImageElement)
    else prints.add(image)
    image.position.set(0, .063, .01)
    frame.add(image)
    frame.userData.memory = memory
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
  const markers = manifest.groups.map((group, index) => {
    const badge = marker(group)
    const ratio = index / Math.max(1, manifest.groups.length - 1)
    const fraction = .077 + .817 * ratio - .08 * Math.exp(-((ratio - .55) ** 2) / .04)
    attachments.push(attachToRibbon(path, fraction, badge.position))
    root.add(badge)
    return badge
  })
  const anchors = [.135, .265, .333, .407, .537, .58, .632, .678, .814, .949]
  const ornaments = featured.map((memory, index) => {
    const slot = index * (anchors.length - 1) / Math.max(1, featured.length - 1)
    const start = Math.floor(slot)
    const fraction = anchors[start] + (anchors[Math.ceil(slot)] - anchors[start]) * (slot - start)
    const hanger = new Group()
    attachments.push(attachToRibbon(path, fraction, hanger.position))
    const offset = hanger.position.clone().setY(0).normalize().multiplyScalar(.82 + .10 * Math.sin(index * 2.1))
    const frame = photo(memory)
    const clasp = new Mesh(clip, metal)
    const claspGlow = new Mesh(glowGeometry, new MeshBasicMaterial({
      color: 0xffd27d, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending,
    }))
    const length = .21 + .16 * (.5 + .5 * Math.cos(index * 4))
    offset.y = -length
    const cord = new CatmullRomCurve3([new Vector3(), offset.clone().multiplyScalar(.54)
      .setY(-length * .25), offset])
    const thread = new Mesh(new TubeGeometry(cord, 12, .007, 5), gold)
    frame.userData.anchor = hanger.position
    clasp.scale.set(.078, .123, .055)
    clasp.position.z = .023
    clasp.rotation.y = -.22
    claspGlow.position.set(0, 0, .025)
    claspGlow.scale.setScalar(.16)
    const pendulum = new Group()
    pendulum.position.copy(offset)
    frame.position.y = -.425
    frame.scale.multiplyScalar(.75)
    pendulum.add(frame, clasp, claspGlow)
    hanger.add(thread, pendulum)
    root.add(hanger)
    return { hanger, frame, pendulum, clasp, claspGlow, lift: 0, swing: 0, velocity: 0 }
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
        const breeze = .036 * Math.sin(time * .73 + index)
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
    const image = textures.get(memory.thumbnail)?.material.map?.image
    return image instanceof HTMLImageElement ? image : undefined
  }
  return { root, photo, markers, hits, update, find, preview, release, dispose }
}
