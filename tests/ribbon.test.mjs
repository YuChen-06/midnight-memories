import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3, Vector2, Raycaster } from 'three'
import { createRibbon, RibbonFrame, RibbonStyleRegistry } from '../src/scene/ribbon/ribbon.ts'
import { createOrnaments } from '../src/scene/ornaments/ornaments.ts'
import { createLetterOrnament } from '../src/scene/ornaments/LetterOrnament.ts'
import { createStar } from '../src/scene/tree/star.ts'
import { demo } from '../src/content/demo.ts'

function run(ribbon, quality, frames, rate = 60) {
  for (let tick = 1; tick <= frames; tick++) ribbon.update(1 / rate, tick / rate, quality)
}

function displacement(path, rest) {
  return Math.max(...path.points.map((point, index) => point.distanceTo(rest[index])))
}

test('the fixed step is independent of refresh rate, pause freezes the cloth and damping settles it', () => {
  const style = structuredClone(RibbonStyleRegistry.champagne)
  const first = createRibbon(style)
  const second = createRibbon()
  const rest = first.path.points.map(point => point.clone())
  run(first, 'high', 60, 30)
  run(second, 'high', 240, 120)
  assert.ok(displacement(first.path, rest) > .01)
  assert.ok(displacement(first.path, second.path.points) < 1e-10)
  const version = first.mesh.geometry.attributes.position.version
  first.update(0, 60, 'high')
  assert.equal(first.mesh.geometry.attributes.position.version, version)
  style.simulation.wind = style.simulation.gravity = 0
  run(first, 'high', 240)
  assert.ok(displacement(first.path, rest) < 1e-6)
  first.dispose()
  second.dispose()
})

test('quality changes reuse geometry, pin the spiral and keep frames continuous at every strip edge', () => {
  const ribbon = createRibbon()
  const { path, mesh } = ribbon
  const rest = path.points.map(point => point.clone())
  const geometry = mesh.geometry
  const { position, normal, uv } = geometry.attributes
  const count = position.count / 4 - 1
  const frame = new RibbonFrame()
  const previous = new Vector3()
  const left = new Vector3()
  const right = new Vector3()
  for (const quality of ['high', 'medium', 'low', 'high', 'static']) {
    run(ribbon, quality, 600)
    assert.equal(geometry, mesh.geometry)
    assert.equal(position, mesh.geometry.attributes.position)
    assert.equal(normal, mesh.geometry.attributes.normal)
    assert.equal(uv, mesh.geometry.attributes.uv)
    const motion = displacement(path, rest)
    if (quality === 'static' || quality === 'low') assert.equal(motion, 0)
    else assert.ok(motion > .01 && motion < .056)
    for (let index = 0; index < path.points.length; index++) {
      if (index % 24 === 0) assert.deepEqual(path.points[index], rest[index])
      if (!index) continue
      const length = path.points[index].distanceTo(path.points[index - 1])
      assert.ok(Math.abs(length / rest[index].distanceTo(rest[index - 1]) - 1) < .04)
    }
    for (let index = 0; index <= count; index++) {
      assert.equal(path.getFrame(index / count, frame), frame)
      assert.ok(Math.abs(frame.normal.length() - 1) < 1e-9)
      assert.ok(Math.abs(frame.binormal.dot(frame.tangent)) < 1e-9)
      if (index) assert.ok(frame.normal.dot(previous) > .96)
      previous.copy(frame.normal)
      left.fromBufferAttribute(position, 4 * index)
      right.fromBufferAttribute(position, 4 * index + 1)
      if (index / count < .96) assert.ok(left.distanceTo(right) > .1)
      left.lerp(right, .5).addScaledVector(frame.normal, -.005)
      assert.ok(left.distanceTo(frame.position) < 1e-6)
    }
  }
  ribbon.dispose()
})

test('intro can reverse while moving and repeated teardown releases every GPU resource once', () => {
  const ribbon = createRibbon()
  const { mesh } = ribbon
  const dust = mesh.children[0]
  const count = dust.count
  const disposed = []
  for (const resource of [dust, dust.geometry, dust.material, mesh.geometry, mesh.material]) {
    resource.addEventListener('dispose', () => disposed.push(resource))
  }
  for (const progress of [0, .65, .25, 1]) {
    ribbon.draw(progress)
    run(ribbon, 'high', 2)
    if (progress === 1) {
      assert.equal(mesh.geometry.drawRange.count, mesh.geometry.index.count)
      assert.equal(dust.count, count)
    } else {
      assert.equal(mesh.geometry.drawRange.count, Math.floor(480 * progress) * 24)
      assert.ok(dust.count < count)
    }
  }
  const version = mesh.geometry.attributes.position.version
  ribbon.dispose()
  ribbon.dispose()
  ribbon.update(.02, 4, 'high')
  assert.equal(mesh.geometry.attributes.position.version, version)
  assert.equal(disposed.length, 5)
  assert.equal(new Set(disposed).size, 5)
})

function mockCanvas(context) {
  const gradient = { addColorStop() {} }
  const brush = new Proxy({}, { get: () => () => gradient })
  globalThis.document = { createElement: () => ({ getContext: () => brush }) }
  globalThis.Image = class { removeAttribute() {} }
  globalThis.Path2D = class {}
  context.after(() => {
    delete globalThis.document
    delete globalThis.Image
    delete globalThis.Path2D
  })
}

test('marker, photo cord and letter follow the moving path without replacing the pick targets', context => {
  mockCanvas(context)
  const ribbon = createRibbon()
  const memory = { id: 'sample', featured: true, thumbnail: 'sample.webp' }
  const camera = new PerspectiveCamera()
  const ornaments = createOrnaments({ groups: [{ icon: 'snow' }], memories: [memory] }, ribbon.path)
  const letter = createLetterOrnament(ribbon.path)
  const [marker, photo] = ornaments.hits
  const hanger = ornaments.root.children[1]
  const initial = hanger.position.clone()
  run(ribbon, 'high', 80)
  ornaments.update(camera, 80 / 60, photo, undefined, false, 1 / 60)
  letter.update(camera, 80 / 60, false, 1)
  assert.notDeepEqual(initial, hanger.position)
  assert.equal(ornaments.find(memory), photo)
  assert.equal(photo.userData.anchor, hanger.position)
  assert.deepEqual(hanger.position, ribbon.path.getPoint(.135))
  assert.deepEqual(marker.position, ribbon.path.getPoint(.077 - .08 * Math.exp(-(.55 ** 2) / .04)))
  assert.equal(letter.hit.userData.anchor, letter.root.position)
  assert.deepEqual(letter.root.position, ribbon.path.getPoint(.36))
  const shade = letter.hit.material.color.r
  letter.update(camera, 80 / 60, true, 1)
  assert.ok(letter.hit.material.color.r > shade)
  letter.root.traverse(object => assert.ok(!object.isSprite))
  ornaments.dispose()
  ribbon.dispose()
})

test('the star has outward-facing facets and solid edges at quarter turn', context => {
  mockCanvas(context)
  const [star, halo] = createStar().children
  star.geometry.computeBoundingBox()
  const { min, max } = star.geometry.boundingBox
  assert.ok(max.z > .1 && min.z < -.1 && max.y < .35)
  assert.ok(halo.scale.x < 2)
  const { index, attributes: { position } } = star.geometry
  for (let start = 0; start < index.count; start += 3) {
    const [first, second, third] = [0, 1, 2].map(offset =>
      new Vector3().fromBufferAttribute(position, index.getX(start + offset)))
    assert.ok(second.sub(first).cross(third.sub(first)).dot(first) > 0)
  }
})

test('hanging paper follows the decoded aspect without moving the clasp or resizing gallery cards', context => {
  const requests = []
  globalThis.Image = class { constructor() { requests.push(this) } }
  context.after(() => { delete globalThis.Image })
  const ribbon = createRibbon()
  const memories = demo.memories.filter(memory => memory.featured).slice(0, 3)
  const ornaments = createOrnaments({ groups: [], memories }, ribbon.path)
  for (const [index, ratio] of [1, .6, 1.6].entries()) {
    const card = ornaments.photo(memories[index])
    card.scale.set(.4, .468, .4)
    const request = requests[index]
    request.naturalWidth = ratio * 100
    request.naturalHeight = 100
    request.onload(new Event('load'))
    assert.equal(card.scale.y, .468)
    const frame = ornaments.hits[index]
    const print = frame.children[0]
    const width = print.scale.x * frame.scale.x
    assert.ok(Math.abs(width / (print.scale.y * frame.scale.y) - ratio) < 1e-8)
    assert.ok(Math.abs((frame.scale.x - width) / width / 2 - .01) < 1e-8)
    assert.ok(Math.abs(print.position.y) < 1e-8)
    assert.equal(frame.position.y + frame.scale.y / 2, 0)
  }
  ornaments.dispose()
  ribbon.dispose()
})

test('default tree keeps every pick target clear and cords on the rendered strip', context => {
  mockCanvas(context)
  const ribbon = createRibbon()
  const ornaments = createOrnaments(demo, ribbon.path)
  const letter = createLetterOrnament(ribbon.path)
  const camera = new PerspectiveCamera(36, 1440 / 900, .1, 65)
  camera.position.set(0, .48, 15.2)
  camera.lookAt(0, -.71, 0)
  camera.updateMatrixWorld()
  const { position } = ribbon.mesh.geometry.attributes
  for (let tick = 0; tick <= 360; tick++) {
    const time = tick / 60
    ribbon.update(tick ? 1 / 60 : 0, time, 'high')
    ornaments.update(camera, time, undefined, undefined, false, 1 / 60)
    letter.update(camera, time, false, 1)
    if (tick % 30) continue
    const boxes = []
    for (const target of [...ornaments.hits, letter.hit]) {
      const anchor = target.userData.anchor ?? target.position
      let distance = Infinity
      for (let index = 0; index < position.count; index += 4) {
        const center = new Vector3()
        for (let corner = 0; corner < 4; corner++) center.add(new Vector3().fromBufferAttribute(position, index + corner))
        distance = Math.min(distance, center.multiplyScalar(.25).distanceTo(anchor))
      }
      assert.ok(distance < .09)
      const { width, height } = target.geometry.parameters
      const corners = [-.5, .5].flatMap(left => [-.5, .5].map(top =>
        target.localToWorld(new Vector3(width * left, height * top, 0)).project(camera)))
      const horizontal = corners.map(point => point.x)
      const vertical = corners.map(point => point.y)
      const box = [Math.min(...horizontal), Math.min(...vertical), Math.max(...horizontal), Math.max(...vertical)]
      assert.ok(box.every(value => Math.abs(value) < 1))
      for (const other of boxes) {
        assert.ok(box[0] > other[2] || box[2] < other[0] || box[1] > other[3] || box[3] < other[1])
      }
      boxes.push(box)
    }
  }
  ornaments.dispose()
  ribbon.dispose()
})

test('a full tree leaves both sides and seal of the envelope clickable while turning', context => {
  mockCanvas(context)
  const ribbon = createRibbon()
  const groups = Array.from({ length: 12 }, () => ({ icon: 'snow' }))
  const memories = groups.map((_, i) => ({
    id: String(i), featured: true, thumbnail: i + '.webp', aspectRatio: i % 2 ? .75 : 1.4,
  }))
  const ornaments = createOrnaments({ groups, memories }, ribbon.path)
  const letter = createLetterOrnament(ribbon.path)
  const camera = new PerspectiveCamera(36, 1.6, .1, 65)
  const targets = [...ornaments.hits, letter.hit]
  const ray = new Raycaster()
  for (const angle of [0, -.17, .17, -.35, .35]) {
    camera.position.set(15.2 * Math.sin(angle), .48, 15.2 * Math.cos(angle))
    camera.lookAt(0, -.71, 0)
    camera.updateMatrixWorld()
    run(ribbon, 'high', 12)
    ornaments.update(camera, 1, undefined, undefined, false, .016)
    letter.update(camera, 1, false, 1)
    for (const target of targets) target.updateWorldMatrix(true, true)
    for (const x of [-.46, 0, .46]) for (const y of [-.28, 0, .28]) {
      const p = letter.hit.localToWorld(new Vector3(x, y, 0)).project(camera)
      ray.setFromCamera(new Vector2(p.x, p.y), camera)
      const hits = ray.intersectObjects(targets, false)
      const badge = hits.find(hit => hit.object.userData.group && Math.hypot(hit.uv.x - .5, hit.uv.y - .5) < .4)
      assert.ok(!badge && hits.find(hit => !hit.object.userData.group)?.object === letter.hit)
    }
  }
  ornaments.dispose()
  ribbon.dispose()
})
