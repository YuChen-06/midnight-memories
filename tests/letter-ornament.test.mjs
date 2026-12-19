import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, CatmullRomCurve3, PerspectiveCamera, Vector3 } from 'three'
import { createLetterOrnament } from '../src/scene/ornaments/LetterOrnament.ts'

test('the wax impression meets the opening tie without moving the envelope pick plane', t => {
  const brush = new Proxy({}, { get: () => () => ({ addColorStop() {} }) })
  globalThis.document = { createElement: () => ({ getContext: () => brush }) }
  globalThis.Path2D = class {}
  t.after(() => {
    delete globalThis.document
    delete globalThis.Path2D
  })
  const path = new CatmullRomCurve3([new Vector3(1, 2, 3), new Vector3(2, 3, 4)])
  const { hit, root, update } = createLetterOrnament(path)
  const camera = new PerspectiveCamera()
  const wax = hit.children.find(mesh => mesh.material.isMeshStandardMaterial)
  const { width, height } = hit.geometry.parameters
  assert.deepEqual([width, height], [1.04, .68])
  assert.equal(wax.position.x, 0)
  assert.ok(Math.abs(.5 - wax.position.y / height - .44) < .001)
  const bounds = new Box3().setFromObject(wax)
  const ratio = (bounds.max.x - bounds.min.x) / width
  assert.ok(ratio > .16 && ratio < .21)
  assert.ok(bounds.min.z >= 0 && bounds.max.z < .04)
  const map = hit.material.map
  for (const amount of [1, .5, 0, .5, 1]) {
    update(camera, 1, true, amount)
    assert.equal(root.visible, amount > 0)
    assert.equal(hit.material.map, map)
    assert.equal(hit.userData.anchor, root.position)
  }
})
