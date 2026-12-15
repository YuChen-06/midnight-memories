import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createParticles } from '../src/scene/tree/particles.ts'

test('tree particles expose deterministic GPU pointer-field uniforms', () => {
  const first = createParticles()
  const second = createParticles()
  const uniforms = first.material.uniforms

  assert.equal(uniforms.pointerStrength.value, 0)
  assert.equal(uniforms.pointerRadius.value, 2.6)
  assert.deepEqual(uniforms.pointer.value.toArray(), [0, 0, 0])
  assert.match(first.material.vertexShader, /pointerInfluence/)
  assert.match(first.material.vertexShader, /wakeInfluence/)
  assert.match(first.material.vertexShader, /pointerStrength/)
  assert.deepEqual(
    first.geometry.attributes.position.array,
    second.geometry.attributes.position.array,
  )
})
