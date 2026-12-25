import { Group, MathUtils, Vector3, type Mesh, type PerspectiveCamera } from 'three'
import { gsap } from 'gsap'
import type { Memory, MemoryGroup } from '../../content/manifest'
import type { createOrnaments } from '../ornaments/ornaments'

export function createCollection(
  camera: PerspectiveCamera,
  ornaments: ReturnType<typeof createOrnaments>,
  pulse: { value: number },
  pulseOrigin: Vector3,
) {
  const arc = new Group()
  camera.add(arc)
  const origin = new Vector3()
  const cards: Mesh[] = []
  const progress = { value: 0 }
  const shift = { value: 0 }
  const decoration = { amount: 1 }
  const treeView = camera.position.clone()
  const galleryView = new Vector3()
  let mounted: Mesh | undefined
  let transition: gsap.core.Timeline | undefined
  let narrow = false
  let bottom = .92

  function clear() {
    for (const card of cards) gsap.killTweensOf(card.userData)
    arc.clear()
    cards.length = 0
    ornaments.release()
  }

  function mount(memories: Memory[], marker: Mesh) {
    pulseOrigin.copy(marker.position)
    for (const memory of memories) {
      const frame = ornaments.photo(memory)
      frame.userData.zoom = 1
      cards.push(frame)
      arc.add(frame)
    }
  }

  function show(marker: Mesh | undefined, memories: Memory[], reduced: boolean, settled: () => void, direction = 0) {
    transition?.kill()
    gsap.killTweensOf(shift)
    const sliding = direction && marker && mounted === marker && progress.value === 1 && !reduced
    if (!sliding) shift.value = 0
    if (decoration.amount === 1) {
      treeView.copy(camera.position)
      galleryView.set(0, -1.85, 0).addScaledVector(camera.getWorldDirection(origin), -21)
    }
    const replacing = mounted !== marker || cards[0]?.userData.memory !== memories[0]
    const fold = replacing ? progress.value * .53 : 0
    transition = gsap.timeline({
      paused: true,
      onUpdate() {
        camera.position.lerpVectors(galleryView, treeView, decoration.amount)
        layout()
      },
      onComplete: () => {
        transition = undefined
        settled()
      },
    })
    if (sliding) {
      transition.to(shift, { value: -direction, duration: .15, ease: 'power2.in' })
        .call(() => {
          clear()
          mount(memories, marker)
          shift.value = direction
        })
        .to(shift, { value: 0, duration: .19, ease: 'power2.out' })
        .play()
      return
    }
    transition.to(decoration, { amount: marker ? 0 : 1, duration: .43, ease: 'power2.inOut' }, 0)
    if (replacing) {
      transition.to(progress, { value: 0, duration: fold, ease: 'none' }, 0)
        .to(pulse, { value: 0, duration: fold }, 0)
        .call(() => {
          clear()
          mounted = marker
          if (marker) mount(memories, marker)
        }, [], fold)
    }
    if (marker) {
      const duration = replacing ? 1.08 : 1.08 * (1 - progress.value)
      transition.to(progress, { value: 1, duration, ease: 'none' }, fold)
        .to(pulse, { value: 1, duration: .28 }, fold)
        .to(pulse, { value: 0, duration: .42 }, fold + .28)
    } else if (!replacing) transition.to(pulse, { value: 0, duration: .2 }, 0)
    if (reduced) transition.progress(1)
    else transition.play()
  }

  function layout() {
    if (!mounted || !cards.length) return
    camera.worldToLocal(origin.copy(mounted.position))
    const span = 2 * Math.tan(MathUtils.degToRad(camera.fov / 2))
    const rows = narrow && cards.length > 5 ? 2 : 1
    const columns = Math.ceil(cards.length / rows)
    const stride = Math.min(.18, camera.aspect * .92 / columns, (bottom - .57) / (1.16 * rows))
    const step = span * Math.max(.05, stride)
    const base = Math.min(.765, bottom - .67 * step / span)
    for (let index = 0; index < cards.length; index++) {
      const frame = cards[index]
      const row = Math.floor(index / columns)
      const count = Math.min(columns, cards.length - row * columns)
      const offset = index % columns - (count - 1) / 2
      const ratio = offset * 2 / count
      const arcHeight = rows === 1 ? .135 : .023
      const center = base - (rows - 1 - row) * stride * 1.13
      const distance = 4 + ratio * ratio * 1.2
      const start = -distance / origin.z
      const phase = MathUtils.clamp(progress.value * 1.36 - .36 * index / Math.max(1, cards.length - 1), 0, 1)
      const move = MathUtils.smootherstep(phase, 0, 1)
      const aspect = frame.userData.aspectRatio || frame.userData.memory?.aspectRatio || 1 / 1.17
      const rowStart = row * columns
      const rowEnd = Math.min(cards.length, rowStart + columns)
      const rowCards = cards.slice(rowStart, rowEnd)
      const aspectSum = rowCards.reduce((sum, card) => sum + MathUtils.clamp(
        card.userData.aspectRatio || card.userData.memory?.aspectRatio || 1 / 1.17, .55, 2.15), 0)
      const unit = Math.min(step * .82, step * rowCards.length / Math.max(1, aspectSum) * .82)
      let cursor = -aspectSum * unit / 2
      for (const card of rowCards) {
        if (card === frame) break
        cursor += unit * MathUtils.clamp(card.userData.aspectRatio || card.userData.memory?.aspectRatio || 1 / 1.17, .55, 2.15)
      }
      const cardAspect = MathUtils.clamp(aspect, .55, 2.15)
      const width = unit * cardAspect * distance * MathUtils.smoothstep(phase, 0, .8) * frame.userData.zoom
      const height = unit * distance * MathUtils.smoothstep(phase, 0, .8) * frame.userData.zoom
      const finalX = (cursor + unit * cardAspect / 2 + shift.value * span * camera.aspect) * distance
      frame.position.set(
        MathUtils.lerp(origin.x * start, finalX, move),
        MathUtils.lerp(origin.y * start, span * distance * (ratio ** 2 * arcHeight + .5 - center), move),
        -distance,
      )
      frame.scale.set(width, height, width)
      frame.rotation.set(0, -ratio * .28, MathUtils.lerp(-.48, ratio * .1, move))
    }
    arc.updateWorldMatrix(true, true)
  }

  function hover(selected: Mesh | undefined, animate: boolean) {
    for (const card of cards) {
      if (card !== selected && card.userData.zoom === 1 && !gsap.isTweening(card.userData)) continue
      gsap.to(card.userData, {
        zoom: card === selected ? 1.15 : 1,
        duration: animate ? .24 : 0, overwrite: true, onUpdate: layout,
      })
    }
  }
  return {
    cards, show, layout, hover, decoration,
    drag(fraction: number) {
      if (transition) return
      gsap.killTweensOf(shift)
      if (!fraction) gsap.to(shift, { value: 0, duration: .16, onUpdate: layout })
      else {
        shift.value = MathUtils.clamp(fraction, -.55, .55)
        layout()
      }
    },
    contains(x: number, y: number) {
      if (!cards.length) return false
      const corner = new Vector3()
      let left = 1, right = -1, top = -1, bottom = 1
      for (const card of cards) {
        for (const u of [-.5, .5]) for (const v of [-.5, .5]) {
          card.localToWorld(corner.set(u, v, 0)).project(camera)
          left = Math.min(left, corner.x)
          right = Math.max(right, corner.x)
          bottom = Math.min(bottom, corner.y)
          top = Math.max(top, corner.y)
        }
      }
      return x >= left - .025 && x <= right + .025 && y >= bottom - .025 && y <= top + .025
    },
    fit(width: number, height: number, toolbarTop: number) {
      narrow = width < 600 && height > width
      bottom = (toolbarTop - 8) / height
      layout()
    },
    get group(): MemoryGroup | undefined { return mounted?.userData.group },
    get transition() { return transition },
    dispose() {
      transition?.kill()
      clear()
    },
  }
}
