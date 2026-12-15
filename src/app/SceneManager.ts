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
import { createRibbon } from '../scene/ribbon/ribbon'
import { createOrnaments } from '../scene/ornaments/ornaments'
import { createLetterOrnament } from '../scene/ornaments/LetterOrnament'
import { createCollection } from '../scene/gallery/collection'

interface Events {
  settled: () => void
  group: (group: MemoryGroup) => void
  memory: (memory: Memory) => void
  letter?: () => void
  hover: (title?: string, event?: PointerEvent) => void
  lost: (lost: boolean) => void
}

export interface PhotoFocus {
  project: () => { center: Vector2, width: number, height: number, rotation: number }
  thumbnail?: HTMLImageElement
  update: (progress: number) => void
  release: () => void
}

export function createScene(canvas: HTMLCanvasElement, manifest: Manifest, events: Events) {
  const context = canvas.getContext('webgl2', { alpha: false, powerPreference: 'high-performance' })
  if (!context) return
  const renderer = new WebGLRenderer({ canvas, context })
  const scene = new Scene()
  const backdrop = new TextureLoader().load(`${import.meta.env.BASE_URL}midnight.webp`)
  backdrop.colorSpace = SRGBColorSpace
  scene.background = backdrop
  const camera = new PerspectiveCamera(36, 1, .1, 65)
  camera.position.set(0, .48, 15.2)
  const controls = new OrbitControls(camera, canvas)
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
  const ornaments = createOrnaments(manifest, ribbon.path)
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
  composer.addPass(new UnrealBloomPass(new Vector2(1, 1), .08, .08, 1.06))
  composer.addPass(new OutputPass())

  const listeners = new AbortController()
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
  let pointerId: number | undefined
  let hovered: Mesh | undefined
  let paused = false
  let reduced = false
  let interacting = false
  let modal = false
  let lost = false
  let pointerInside = false
  let pointerStrengthValue = 0
  let pointerStrengthTarget = 0
  let pointerSampleTime = 0
  let resumeAt = 0
  let last = 0
  let time = 0

  function setRay(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2)
    ray.setFromCamera(pointer, camera)
  }

  function pick(event: PointerEvent) {
    if (modal || lost) return
    setRay(event)
    intersections.length = 0
    if (collection.group || collection.transition) {
      ray.intersectObjects(ornaments.markers, false, intersections)
      if (!collection.transition) ray.intersectObjects(collection.cards, false, intersections)
    } else ray.intersectObjects(ornaments.hits, false, intersections)
    const badge = intersections.find(hit => hit.object.userData.group &&
      hit.uv && Math.hypot(hit.uv.x - .5, hit.uv.y - .5) < .46)
    return badge?.object ?? intersections.find(hit => hit.object === letter?.hit || hit.object.userData.memory)?.object
  }

  function syncPointerStrength() {
    pointerStrengthTarget = !reduced && !modal && pointerInside ? hovered ? 1.15 : .68 : 0
  }

  function resetPointer() {
    pointerInside = false
    pointerSampleTime = 0
    pointerStrengthValue = pointerStrengthTarget = 0
    pointerVelocityTarget.set(0, 0, 0)
    pointerVelocityValue.set(0, 0, 0)
    pointerId = undefined
    hover()
  }

  function trackPointer(event: PointerEvent, hit?: Mesh) {
    if (modal || lost || reduced) return
    if (event.buttons) setRay(event)
    camera.getWorldDirection(pointerNormal)
    pointerPlane.setFromNormalAndCoplanarPoint(pointerNormal, scene.position)
    previousTarget.copy(pointerTarget)
    pointerInside = !!ray.ray.intersectPlane(pointerPlane, pointerTarget)
    if (pointerInside) {
      const sampleTime = event.timeStamp || performance.now()
      const elapsed = Math.max(16, sampleTime - pointerSampleTime)
      if (hit?.userData.anchor) pointerTarget.copy(hit.userData.anchor)
      else if (hit?.userData.group) pointerTarget.copy(hit.position)
      if (!pointerSampleTime) pointerPosition.copy(pointerTarget)
      pointerVelocityTarget.copy(pointerTarget).sub(previousTarget).multiplyScalar(pointerSampleTime ? 80 / elapsed : 0)
      if (pointerVelocityTarget.length() > 1.5) pointerVelocityTarget.setLength(1.5)
      pointerSampleTime = sampleTime
    }
    syncPointerStrength()
  }

  function hover(object?: Mesh, event?: PointerEvent) {
    if (object !== hovered) {
      hovered = object
      canvas.style.cursor = object ? 'pointer' : ''
      if (collection.group) collection.hover(object, !reduced)
      syncPointerStrength()
    }
    events.hover(object && object === letter?.hit ? 'Open invitation' :
      object?.userData.group?.title ?? object?.userData.memory?.title, event)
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
  }, options)
  canvas.addEventListener('pointermove', event => {
    const hit = event.buttons ? undefined : pick(event)
    trackPointer(event, hit)
    if (event.buttons) {
      if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) pointerId = undefined
      return
    }
    hover(hit, event)
  }, options)
  canvas.addEventListener('pointerleave', () => {
    pointerInside = false
    pointerSampleTime = 0
    syncPointerStrength()
    hover()
  }, options)
  canvas.addEventListener('pointercancel', resetPointer, options)
  canvas.addEventListener('pointerup', event => {
    if (event.pointerId !== pointerId) return
    pointerId = undefined
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) return
    const hit = pick(event)
    if (hit?.userData.group) events.group(hit.userData.group)
    if (hit?.userData.memory) events.memory(hit.userData.memory)
    if (hit && hit === letter?.hit) events.letter?.()
  }, options)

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

  function showGroup(group: MemoryGroup | undefined, memories: Memory[]) {
    hover()
    lockCamera()
    const marker = group && ornaments.markers[manifest.groups.indexOf(group)]
    collection.show(marker, memories, reduced, () => {
      controls.enabled = !group && !modal
      idle()
      events.settled()
    })
  }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    const ratio = Math.min(window.devicePixelRatio, settings.pixelRatio)
    camera.aspect = width / height
    camera.fov = Math.max(36, 2 * Math.atan(.25 / camera.aspect) * 180 / Math.PI)
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    composer.setPixelRatio(ratio)
    composer.setSize(width, height)
    tree.material.uniforms.scale.value = snow.material.uniforms.scale.value = ratio * height / 860
    collection.layout()
  }

  function render(now: number) {
    const delta = Math.min(.08, (now - last) / 1000)
    last = now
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
    ribbon.mesh.material.uniforms.time.value = time
    ribbon.mesh.material.uniforms.pointer.value.copy(pointerPosition)
    ribbon.mesh.material.uniforms.pointerStrength.value = pointerStrengthValue
    star.quaternion.copy(camera.quaternion)
    const { group: mounted, decoration } = collection
    ornaments.update(camera, time, hovered, mounted, reduced, delta)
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
    composer.render(delta)
  }
  function updateIntro() {
    scene.backgroundIntensity = intro.sky
    snow.material.uniforms.reveal.value = intro.sky
    tree.material.uniforms.reveal.value = intro.gather
    star.scale.setScalar(intro.star)
    ribbon.draw(intro.ribbon)
  }
  function syncLoop() {
    renderer.setAnimationLoop(lost || document.hidden ? null : render)
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    lost = true
    resetPointer()
    syncLoop()
    events.lost(true)
  }, options)
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    resize()
    syncLoop()
    events.lost(false)
  }, options)
  document.addEventListener('visibilitychange', syncLoop, options)
  window.addEventListener('resize', resize, options)
  resize()
  syncLoop()
  return {
    showGroup,
    intro,
    updateIntro,
    setMotion(stop: boolean, reduce: boolean) {
      paused = stop
      reduced = reduce
      controls.enableDamping = !reduced
      if (reduce) collection.transition?.progress(1)
      if (reduce) resetPointer()
      syncPointerStrength()
    },
    setModal(open: boolean) {
      hover()
      modal = open
      if (open) lockCamera()
      else controls.enabled = !collection.group && !collection.transition
      collection.transition?.paused(open)
      if (open) resetPointer()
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
        camera.position.lerpVectors(position, closeUp, progress)
        controls.target.lerpVectors(target, center, progress)
        camera.lookAt(controls.target)
        camera.updateMatrixWorld()
      }
    },
    focusPhoto(memory: Memory): PhotoFocus | undefined {
      if (collection.transition || lost) return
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
      controls.dispose()
      collection.dispose()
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
