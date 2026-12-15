import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { createRibbon, RibbonFrame, RibbonStyleRegistry } from '../src/scene/ribbon/ribbon.ts'
import { createOrnaments } from '../src/scene/ornaments/ornaments.ts'
import { createLetterOrnament } from '../src/scene/ornaments/LetterOrnament.ts'
import { createStar } from '../src/scene/tree/star.ts'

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

test('marker, photo cord and letter follow the moving path without replacing the pick targets', context => {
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
  const [star] = createStar().children
  star.geometry.computeBoundingBox()
  const { min, max } = star.geometry.boundingBox
  assert.ok(max.z > .1 && min.z < -.1 && max.y < .35)
  ornaments.dispose()
  ribbon.dispose()
})
