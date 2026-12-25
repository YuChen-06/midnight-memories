import { author } from '../content/author'
import {
  DirectionalLight, HemisphereLight, InstancedMesh, MathUtils, Mesh, PerspectiveCamera, Plane, Points,
  Raycaster, Scene, Sprite, SRGBColorSpace, TextureLoader, Vector2, Vector3, WebGLRenderer,
  type Intersection,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { settings } from '../config/scene'
import type { Manifest, Memory, MemoryGroup } from '../content/manifest'
import { createParticles } from '../scene/tree/particles'
import { createStar } from '../scene/tree/star'
import { createRibbon, type RibbonQuality } from '../scene/ribbon/ribbon'
import { createOrnaments } from '../scene/ornaments/ornaments'
import { createLetterOrnament } from '../scene/ornaments/LetterOrnament'
import { createCollection } from '../scene/gallery/collection'
import { pageWheel } from './PageGesture'
import { frameBudget } from './frameBudget'

type Point = Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerType' | 'buttons' | 'timeStamp'>

export type SceneAction =
  | { type: 'hover' | 'select', point: Point }
  | { type: 'palm', x: number, y: number, strength: number }

interface Events {
  page: (direction: number) => boolean
  paged: () => boolean
  blank: () => void
  settled: () => void
  group: (group: MemoryGroup) => void
  memory: (memory: Memory) => void
  letter?: () => void
  hover: (title?: string, x?: number, y?: number) => void
  lost: () => void
  firstFrame: () => void
  failed: () => void
  collectionBottom: () => number
}

export interface PhotoFocus {
  project: () => { center: Vector2, width: number, height: number, rotation: number }
  thumbnail?: HTMLImageElement
  update: (progress: number) => void
  release: () => void
}

export function createScene(canvas: HTMLCanvasElement, manifest: Manifest, events: Events) {
  let renderer: WebGLRenderer | undefined
  const listeners = new AbortController()
  if (import.meta.env.DEV) canvas.addEventListener('webglcontextcreationerror', event => {
    console.warn('WebGL context creation failed', 'statusMessage' in event ? event.statusMessage : 'unknown')
  }, { once: true, signal: listeners.signal })
  try {
    const context = canvas.getContext('webgl2', { alpha: false, powerPreference: 'high-performance' })
    if (!context) {
      listeners.abort()
      return
    }
    renderer = new WebGLRenderer({ canvas, context })
    return setupScene(canvas, manifest, events, renderer, listeners)
  } catch (error) {
    listeners.abort()
    renderer?.dispose()
    if (import.meta.env.DEV) console.warn('WebGL initialization failed', error)
    return
  }
}

function setupScene(canvas: HTMLCanvasElement, manifest: Manifest, events: Events,
  renderer: WebGLRenderer, listeners: AbortController) {
  const context = renderer.getContext()
  renderer.debug.onShaderError = (gl, program) => {
    throw new Error(gl.getProgramInfoLog(program) || 'WebGL shader failed')
  }
  const scene = new Scene()
  const backdrop = new TextureLoader().load(`${import.meta.env.BASE_URL}midnight.webp`)
  backdrop.colorSpace = SRGBColorSpace
  scene.background = backdrop
  const camera = new PerspectiveCamera(36, 1, .1, 65)
  camera.position.set(0, .48, 15.2)
  const controls = new OrbitControls(camera, canvas)
  listeners.signal.addEventListener('abort', () => controls.dispose(), { once: true })
  controls.target.set(0, -.71, 0)
  controls.enablePan = false
  controls.enableDamping = true
  controls.dampingFactor = .075
  controls.autoRotateSpeed = .24
  controls.rotateSpeed = .58
  controls.minPolarAngle = 1.15
  controls.maxPolarAngle = 1.78
  controls.minDistance = 9.8
  controls.maxDistance = 21
  controls.update()
  const light = new DirectionalLight(0xffeecc, 3.8)
  light.position.set(-4, 6, 2)
  const tree = createParticles()
  const snow = createParticles(true)
  const star = createStar()
  const ribbon = createRibbon()
  const ornaments = createOrnaments(manifest, ribbon.path,
    import.meta.env.MODE === 'primary' && manifest.memories[0]?.thumbnail.startsWith('/primary-content/'))
  const hangers = ornaments.root.children.slice(ornaments.markers.length)
  const letter = events.letter && createLetterOrnament(ribbon.path)
  if (letter) {
    ornaments.root.add(letter.root)
    ornaments.hits.push(letter.hit)
  }
  const { origin, pointer: pointerField, pointerStrength, pointerVelocity, pulse } = tree.material.uniforms
  const collection = createCollection(camera, ornaments, pulse, origin.value)
  const intro = { sky: 1, gather: 1, star: 1, ribbon: 1, ornaments: 1 }
  scene.add(camera, light, new HemisphereLight(0xfff2e0, 0xff9332, 1.4),
    star, tree, snow, ribbon.mesh, ornaments.root)
  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new Vector2(1, 1), .08, .08, 1.06)
  composer.addPass(bloom)
  // RenderPass and bloom use the same buffer. Output goes straight to the screen.
  const output = new OutputPass()
  output.needsSwap = false
  composer.addPass(output)
  const target = composer.readBuffer
  target.resolveDepthBuffer = false
  // Some drivers silently round 2x up to 4x. Require exact support for both attachments.
  const msaa2 = 'getInternalformatParameter' in context &&
    [context.RGBA16F, context.DEPTH_COMPONENT24].every(format =>
      context.getInternalformatParameter(context.RENDERBUFFER, format, context.SAMPLES)?.includes(2))

  const options = { signal: listeners.signal }
  const ray = new Raycaster()
  const pointer = new Vector2()
  const pointerNormal = new Vector3()
  const pointerTarget = new Vector3()
  const pointerPosition = new Vector3()
  const pointerVelocityTarget = new Vector3()
  const pointerVelocityValue = new Vector3()
  const pointerPlane = new Plane()
  const previousTarget = new Vector3()
  const intersections: Intersection<Mesh>[] = []
  const down = new Vector2()
  let downHit: Mesh | undefined
  const palmTarget = new Vector3()
  const palmPointer = new Vector2()
  let palmStrength = 0
  const field = tree.material.uniforms
  const projected = new Vector3()
  let pointerId: number | undefined
  let hovered: Mesh | undefined
  let paused = false
  let reduced = false
  let interacting = false
  let modal = false
  let lost = false
  let awaitingFrame = true
  let pointerInside = false
  let pointerStrengthValue = 0
  let pointerStrengthTarget = 0
  let pointerSampleTime = 0
  let resumeAt = 0
  let last = 0
  let time = 0
  let dirty = true
  let quality: RibbonQuality = 'high'
  const sampleFrame = frameBudget()
  let loadLevel = 0

  function setRay(event: Point) {
    const rect = canvas.getBoundingClientRect()
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2)
    ray.setFromCamera(pointer, camera)
  }

  function pick(event: Point) {
    if (modal || lost) return
    setRay(event)
    intersections.length = 0
    if (collection.group || collection.transition) {
      ray.intersectObjects(ornaments.markers, false, intersections)
      ray.intersectObjects(collection.cards, false, intersections)
    } else ray.intersectObjects(ornaments.hits, false, intersections)
    const badge = intersections.find(hit => hit.object.userData.group &&
      hit.uv && Math.hypot(hit.uv.x - .5, hit.uv.y - .5) < .4)
    const direct = badge?.object ?? intersections.find(hit => hit.object === letter?.hit || hit.object.userData.memory)?.object
    if (direct || event.pointerType !== 'touch') return direct
    let closest: Mesh | undefined
    let radius = 22
    const check = (objects: Mesh[]) => {
      for (const object of objects) {
        object.getWorldPosition(projected).project(camera)
        const distance = Math.hypot((projected.x - pointer.x) * canvas.clientWidth, (projected.y - pointer.y) * canvas.clientHeight) / 2
        if (distance < radius) {
          radius = distance
          closest = object
        }
      }
    }
    if (collection.group || collection.transition) {
      check(ornaments.markers)
      check(collection.cards)
    } else check(ornaments.hits)
    return closest
  }

  function syncPointerStrength() {
    pointerStrengthTarget = !reduced && !modal && pointerInside ? hovered ? 1.15 : .68 : 0
  }

  let swipe: number | undefined
  const wheel = pageWheel()
  function onCards(e: MouseEvent) {
    if (modal || lost || !events.paged() || !collection.group) return false
    const rect = canvas.getBoundingClientRect()
    return collection.contains(2 * (e.clientX - rect.left) / rect.width - 1, 1 - 2 * (e.clientY - rect.top) / rect.height)
  }
  function stopSwipe() {
    if (swipe !== undefined && !reduced) collection.drag(0)
    swipe = undefined
  }
  function resetPointer() {
    stopSwipe()
    pointerInside = false
    pointerSampleTime = 0
    pointerStrengthValue = pointerStrengthTarget = 0
    pointerVelocityTarget.set(0, 0, 0)
    pointerVelocityValue.set(0, 0, 0)
    pointerId = undefined
    hover()
  }

  function resetInputs() {
    resetPointer()
    palmStrength = field.palmStrength.value = 0
  }

  function trackPointer(event: Point, hit?: Mesh) {
    if (modal || lost || reduced) return
    if (event.buttons) setRay(event)
    camera.getWorldDirection(pointerNormal)
    pointerPlane.setFromNormalAndCoplanarPoint(pointerNormal, scene.position)
    previousTarget.copy(pointerTarget)
    pointerInside = !!ray.ray.intersectPlane(pointerPlane, pointerTarget)
    if (pointerInside) {
      const sampleTime = event.timeStamp || performance.now()
      const elapsed = Math.max(16, sampleTime - pointerSampleTime)
      if (hit) {
        hit.getWorldPosition(projected)
        pointerPlane.setFromNormalAndCoplanarPoint(pointerNormal, projected)
        ray.ray.intersectPlane(pointerPlane, pointerTarget)
      }
      if (!pointerSampleTime) {
        pointerPosition.copy(pointerTarget)
        field.trail.value.copy(pointerTarget)
      }
      pointerVelocityTarget.copy(pointerTarget).sub(previousTarget).multiplyScalar(pointerSampleTime ? 80 / elapsed : 0)
      if (pointerVelocityTarget.length() > 1.5) pointerVelocityTarget.setLength(1.5)
      pointerSampleTime = sampleTime
    }
    syncPointerStrength()
  }

  function hover(object?: Mesh, event?: Point) {
    if (object !== hovered) {
      hovered = object
      canvas.style.cursor = object ? 'pointer' : ''
      if (collection.group) collection.hover(object, !reduced)
      syncPointerStrength()
    }
    if (!object || !event) return events.hover()
    object.getWorldPosition(projected).project(camera)
    const x = (1 + projected.x) * canvas.clientWidth / 2
    const y = (1 - projected.y) * canvas.clientHeight / 2
    events.hover(object === letter?.hit ? author.copy.letterHint :
      object.userData.group?.hoverLabel ?? object.userData.group?.title ?? object.userData.memory?.title, x, Math.min(y - 30, event.clientY - 18))
  }

  function idle() {
    interacting = false
    resumeAt = performance.now() + settings.idleMs
  }
  controls.addEventListener('start', () => {
    interacting = true
    controls.autoRotate = false
    hover()
  })
  controls.addEventListener('end', idle)
  canvas.addEventListener('pointerdown', event => {
    pointerId = event.button === 0 && event.isPrimary ? event.pointerId : undefined
    down.set(event.clientX, event.clientY)
    if (pointerId !== undefined && !controls.enabled && canvas.hasPointerCapture(event.pointerId) === false &&
        event.isTrusted) canvas.setPointerCapture(pointerId)
    stopSwipe()
    if (pointerId !== undefined && onCards(event)) swipe = pointerId
    downHit = pointerId === undefined ? undefined : pick(event)
    if (event.pointerType === 'touch') {
      if (pointerId === undefined) return resetPointer()
      hover(downHit, event)
      trackPointer(event, downHit)
    }
  }, options)
  canvas.addEventListener('pointermove', event => {
    if (!event.buttons) return action({ type: 'hover', point: event })
    const dx = event.clientX - down.x
    if (!reduced && swipe === event.pointerId && Math.abs(dx) > Math.max(9, Math.abs(event.clientY - down.y))) {
      collection.drag(dx / canvas.clientWidth)
    }
    trackPointer(event)
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > (event.pointerType === 'touch' ? 9 : 5)) {
      pointerId = undefined
      if (hovered) hover()
    }
  }, options)
  function leave() {
    pointerInside = false
    pointerSampleTime = 0
    syncPointerStrength()
    hover()
  }
  canvas.addEventListener('pointerleave', leave, options)
  canvas.addEventListener('wheel', event => {
    pointerId = undefined
    if (event.ctrlKey || event.metaKey || !onCards(event)) return
    const direction = wheel(event, canvas.clientHeight)
    if (direction) events.page(direction)
    if (event.cancelable) event.preventDefault()
  }, { ...options, passive: false })
  window.addEventListener('blur', resetPointer, options)
  canvas.addEventListener('pointercancel', resetPointer, options)
  canvas.addEventListener('lostpointercapture', resetPointer, options)
  canvas.addEventListener('touchend', event => {
    if (event.cancelable) event.preventDefault()
  }, { ...options, passive: false })
  canvas.addEventListener('pointerup', event => {
    if (event.pointerId === swipe) {
      const dx = event.clientX - down.x
      if (Math.abs(dx) > Math.max(Math.min(64, canvas.clientWidth * .11), Math.abs(event.clientY - down.y) * 1.3)) {
        swipe = pointerId = undefined
        if (!events.page(-Math.sign(dx)) && !reduced) collection.drag(0)
        return
      }
      stopSwipe()
    }
    const tapped = event.pointerId === pointerId
    if (event.pointerType === 'touch') resetPointer()
    if (!tapped) return
    pointerId = undefined
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > (event.pointerType === 'touch' ? 9 : 5)) return
    action({ type: 'select', point: event })
  }, options)

  function action(input: SceneAction) {
    if (lost || awaitingFrame || modal || canvas.closest('[inert]')) return
    if (input.type === 'palm') {
      palmStrength = reduced ? 0 : MathUtils.clamp(input.strength, 0, 1)
      if (palmStrength) palmPointer.set(input.x, input.y)
      return
    }
    const hit = pick(input.point)
    if (input.type === 'hover') {
      trackPointer(input.point, hit)
      return hover(hit, input.point)
    }
    if (hit !== downHit || (collection.transition && hit?.userData.memory)) return
    if (!hit) return events.blank()
    if (hit.userData.group) events.group(hit.userData.group)
    if (hit.userData.memory && !ornaments.previews?.retry(hit.userData.memory.thumbnail)) events.memory(hit.userData.memory)
    if (hit && hit === letter?.hit) events.letter?.()
  }

  function lockCamera() {
    if (!controls.enabled) return
    controls.autoRotate = false
    controls.saveState()
    controls.enableDamping = false
    controls.update()
    controls.reset()
    controls.enableDamping = !reduced
    controls.enabled = false
  }

  function showGroup(group: MemoryGroup | undefined, memories: Memory[], instant = false, direction = 0) {
    swipe = undefined
    hover()
    lockCamera()
    const marker = group && ornaments.markers[manifest.groups.indexOf(group)]
    if (group) fitCollection()
    ornaments.previews?.prepare(memories.map(memory => memory.thumbnail))
    collection.show(marker, memories, reduced || instant, () => {
      controls.enabled = !group && !modal
      idle()
      events.settled()
    }, direction)
    if (lost || document.hidden || modal) collection.transition?.pause()
  }

  function fitCollection() {
    const bottom = events.collectionBottom()
    if (bottom > 0 && canvas.clientHeight) {
      collection.fit(canvas.clientWidth, canvas.clientHeight, bottom)
      dirty = true
    }
  }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height || lost) return
    dirty = true
    const compact = Math.min(width, height) <= 540
    quality = compact ? 'low' : Math.min(width, height) <= 800 ? 'medium' : 'high'
    const ratio = Math.min(window.devicePixelRatio, compact ? 1.35 : settings.pixelRatio) * [1, .86, .75][loadLevel]
    camera.aspect = width / height
    camera.fov = Math.max(36, 2 * Math.atan(.31 / camera.aspect) * 180 / Math.PI)
    camera.updateProjectionMatrix()
    bloom.enabled = !compact && loadLevel < 2
    field.detailed.value = !compact && loadLevel < 2
    snow.geometry.setDrawRange(0, loadLevel === 2 ? 220 : compact ? 320 : settings.snow)
    canvas.parentElement?.classList.toggle('economy', loadLevel === 2)
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    composer.setPixelRatio(ratio)
    composer.setSize(width, height)
    // Bound extra multisample storage to about 36 MB and drop it on the first downshift.
    const samples = msaa2 && !loadLevel && target.width * target.height <= 1_500_000 ? 2 : 0
    if (target.samples !== samples) {
      target.dispose()
      target.samples = samples
    }
    tree.material.uniforms.scale.value = snow.material.uniforms.scale.value = ratio * Math.min(height, width * 1.32) / 860
    fitCollection()
  }

  function fail(error: unknown) {
    if (lost || listeners.signal.aborted) return
    if (context.isContextLost()) return loseContext()
    renderer.setAnimationLoop(null)
    listeners.abort()
    if (import.meta.env.DEV) console.warn('WebGL rendering failed', error)
    events.failed()
  }

  function render(now: number) {
    if (lost || document.hidden || listeners.signal.aborted) return
    try {
      draw(now)
    } catch (error) {
      fail(error)
    }
  }

  function draw(now: number) {
    const elapsed = last ? (now - last) / 1000 : 0
    const delta = Math.min(.08, elapsed)
    last = now
    if (modal && intro.ornaments === 1 && !dirty) return
    const budget = sampleFrame(paused || modal || collection.transition ? 0 : elapsed)
    if (budget !== loadLevel) {
      loadLevel = budget
      resize()
    }
    dirty = false
    if (!paused && (!modal || intro.ornaments < 1)) time += delta
    if (controls.enabled) {
      controls.autoRotate = !paused && !interacting && !hovered && now > resumeAt
      controls.update(delta)
    }
    const pointerEase = 1 - Math.exp(-delta * 9)
    pointerPosition.lerp(pointerTarget, pointerEase)
    pointerStrengthValue = MathUtils.lerp(pointerStrengthValue, pointerStrengthTarget, pointerEase)
    pointerVelocityTarget.multiplyScalar(Math.exp(-delta * 10))
    pointerVelocityValue.lerp(pointerVelocityTarget, 1 - Math.exp(-delta * 14))
    pointerField.value.copy(pointerPosition)
    pointerStrength.value = pointerStrengthValue
    pointerVelocity.value.copy(pointerVelocityValue)
    tree.material.uniforms.time.value = snow.material.uniforms.time.value = time
    ribbon.update(paused || modal ? 0 : delta, time, reduced ? 'static' : quality)
    ribbon.mesh.material.uniforms.pointer.value.copy(pointerPosition)
    ribbon.mesh.material.uniforms.pointerStrength.value = pointerStrengthValue
    field.trail.value.lerp(pointerPosition, 1 - Math.exp(-delta * 5))
    if (palmStrength) {
      ray.setFromCamera(palmPointer, camera)
      camera.getWorldDirection(pointerNormal)
      pointerPlane.setFromNormalAndCoplanarPoint(pointerNormal, scene.position)
      ray.ray.intersectPlane(pointerPlane, palmTarget)
      if (field.palmStrength.value < .001) {
        field.palm.value.copy(palmTarget)
        field.palmTrail.value.copy(palmTarget)
      }
      field.palm.value.lerp(palmTarget, pointerEase)
    }
    field.palmTrail.value.lerp(field.palm.value, 1 - Math.exp(-delta * 5))
    field.palmStrength.value = MathUtils.lerp(field.palmStrength.value, palmStrength, pointerEase)
    const { group: mounted, decoration } = collection
    ornaments.update(camera, time, hovered, mounted, reduced, modal ? 0 : delta)
    letter?.update(camera, time, hovered === letter.hit, intro.ornaments * decoration.amount)
    if (decoration.amount > 0) {
      for (let index = 0; index < hangers.length; index++) {
        const hanger = hangers[index]
        const phase = intro.ornaments * 1.55 - .55 * index / Math.max(1, hangers.length - 1)
        hanger.visible = decoration.amount > 0 && phase > 0
        hanger.scale.setScalar(MathUtils.smoothstep(phase, 0, 1) * decoration.amount)
      }
      for (const marker of ornaments.markers) marker.material.opacity *= intro.ornaments
    }
    ornaments.flush()
    composer.render(delta)
    if (intro.ornaments === 1 && !modal) ornaments.previews?.warm()
    // A restored context needs a fresh draw, even when a dialog has paused the scene.
    if (!awaitingFrame || lost) return
    if (context.isContextLost()) return loseContext()
    if (!renderer.info.render.calls || context.getError() !== context.NO_ERROR) {
      throw new Error('WebGL did not render the first frame')
    }
    awaitingFrame = false
    events.firstFrame()
  }
  function updateIntro() {
    dirty = true
    scene.backgroundIntensity = intro.sky
    snow.material.uniforms.reveal.value = intro.sky
    tree.material.uniforms.reveal.value = intro.gather
    star.scale.setScalar(intro.star)
    ribbon.draw(intro.ribbon)
  }
  function syncPreviews() {
    // The opening animation locks controls too, but its covers are already needed.
    ornaments.previews?.pause(lost || document.hidden || (modal && !canvas.closest('[inert]')) ||
      document.documentElement.style.visibility === 'hidden')
  }
  function syncLoop() {
    syncPreviews()
    last = 0
    if (lost || document.hidden) {
      resetInputs()
      idle()
    }
    dirty = true
    collection.transition?.paused(lost || document.hidden || modal)
    renderer.setAnimationLoop(lost || document.hidden ? null : render)
  }
  function loseContext() {
    if (lost) return
    lost = awaitingFrame = true
    syncLoop()
    events.lost()
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    loseContext()
  }, options)
  canvas.addEventListener('webglcontextrestored', () => {
    if (!lost || context.isContextLost()) return
    lost = false
    // Measure the real viewport without exposing the canvas before the first draw.
    canvas.style.visibility = 'hidden'
    canvas.hidden = false
    try {
      resize()
      syncLoop()
    } catch (error) {
      fail(error)
    }
  }, options)
  document.addEventListener('visibilitychange', syncLoop, options)
  window.addEventListener('session-resumed', syncLoop, options)
  window.addEventListener('resize', () => {
    try {
      resize()
    } catch (error) {
      fail(error)
    }
  }, options)
  resize()
  syncLoop()
  return {
    action,
    showGroup,
    fitCollection,
    intro,
    updateIntro,
    setMotion(stop: boolean, reduce: boolean) {
      paused = stop
      reduced = reduce
      controls.enableDamping = !reduced
      if (reduce) collection.transition?.progress(1)
      if (reduce) resetInputs()
      syncPointerStrength()
    },
    setModal(open: boolean) {
      hover()
      modal = open
      syncPreviews()
      if (open) lockCamera()
      else controls.enabled = !collection.group && !collection.transition
      dirty = true
      collection.transition?.paused(open || lost || document.hidden)
      if (open) resetInputs()
      syncPointerStrength()
      idle()
    },
    focusLetter() {
      if (!letter || collection.group || collection.transition || lost) return
      const position = camera.position.clone()
      const target = controls.target.clone()
      const center = letter.hit.getWorldPosition(target.clone())
      const closeUp = position.clone().sub(target).multiplyScalar(.48).add(center)
      return (progress: number) => {
        dirty = true
        camera.position.lerpVectors(position, closeUp, progress)
        controls.target.lerpVectors(target, center, progress)
        camera.lookAt(controls.target)
        camera.updateMatrixWorld()
      }
    },
    preview: ornaments.preview,
    focusPhoto(memory: Memory): PhotoFocus | undefined {
      if (collection.transition || lost || awaitingFrame) return
      const frame = collection.group
        ? collection.cards.find(card => card.userData.memory?.id === memory.id)
        : ornaments.find(memory)
      if (!frame) return
      const project = () => {
        const rect = canvas.getBoundingClientRect()
        camera.updateMatrixWorld()
        const [topLeft, topRight, bottomRight, bottomLeft] = [
          [-.5, .5], [.5, .5], [.5, -.5], [-.5, -.5],
        ].map(([horizontal, vertical]) => {
          const point = frame.localToWorld(new Vector3(horizontal, vertical, 0)).project(camera)
          return new Vector2(rect.left + (1 + point.x) * rect.width / 2, rect.top + (1 - point.y) * rect.height / 2)
        })
        return {
          width: topLeft.distanceTo(topRight),
          height: topLeft.distanceTo(bottomLeft),
          rotation: MathUtils.radToDeg(Math.atan2(topRight.y - topLeft.y, topRight.x - topLeft.x)),
          center: topLeft.add(topRight).add(bottomRight).add(bottomLeft).multiplyScalar(.25),
        }
      }
      const zoom = camera.zoom
      const thumbnail = ornaments.preview(memory)
      frame.visible = false
      function update(progress: number) {
        dirty = true
        camera.zoom = zoom * (1 + progress * .035)
        camera.updateProjectionMatrix()
      }
      return {
        project, thumbnail, update,
        release() {
          frame.visible = true
          update(0)
        },
      }
    },
    dispose() {
      renderer.setAnimationLoop(null)
      listeners.abort()
      collection.dispose()
      ribbon.dispose()
      ornaments.dispose()
      scene.traverse(object => {
        if (object instanceof InstancedMesh) object.dispose()
        if (object instanceof Mesh || object instanceof Points || object instanceof Sprite) {
          object.geometry.dispose()
          if (!object.parent?.userData.memory) {
            object.material.map?.dispose()
            object.material.dispose()
          }
        }
      })
      backdrop.dispose()
      composer.passes.forEach(pass => pass.dispose())
      composer.dispose()
      renderer.dispose()
    },
  }
}
