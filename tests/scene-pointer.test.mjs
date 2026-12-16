import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createParticles } from '../src/scene/tree/particles.ts'

test('tree particles expose deterministic GPU pointer-field uniforms', () => {
  const first = createParticles()
  const second = createParticles()
  const uniforms = first.material.uniforms

  assert.equal(uniforms.pointerStrength.value, 0)
  assert.equal(uniforms.pointerRadius.value, 1.36)
  assert.deepEqual(uniforms.pointer.value.toArray(), [0, 0, 0])
  assert.match(first.material.vertexShader, /pointerInfluence/)
  assert.match(first.material.vertexShader, /wakeInfluence/)
  assert.match(first.material.vertexShader, /pointerStrength/)
  assert.match(first.material.vertexShader, /vec2 swirl/)
  assert.doesNotMatch(first.material.vertexShader, /ripple|pointerDistance|brightness.*Influence/)
  assert.deepEqual(uniforms.pointerVelocity.value.toArray(), [0, 0, 0])
  assert.doesNotMatch(first.material.vertexShader, /pos\.xz\s*\*=/)
  assert.deepEqual(
    first.geometry.attributes.position.array,
    second.geometry.attributes.position.array,
  )
})

test('pointer response stays local and uses the existing input contract', () => {
  const tree = createParticles()
  const snow = createParticles(true)
  const source = tree.material.vertexShader
  const uniformNames = Object.keys(tree.material.uniforms).sort()

  assert.deepEqual(uniformNames, [
    'detailed',
    'origin',
    'palm',
    'palmStrength',
    'palmTrail',
    'pointer',
    'pointerRadius',
    'pointerStrength',
    'pointerVelocity',
    'pulse',
    'reveal',
    'scale',
    'time',
    'trail',
  ])
  assert.match(source, /radius \* clamp\(depthScale/)
  assert.match(source, /view\.xy - pointerView\.xy \* depthScale/)
  assert.match(source, /dot\(stretched, stretched\)/)
  assert.match(source, /pointerInfluence = strength \* depthFade/)
  assert.match(source, /vec2\(-radial\.y, radial\.x\)/)
  assert.match(source, /carry \/ max\(\.08, speed\)/)
  assert.match(source, /wakeInfluence = strength \* depthFade \* motion/)
  assert.match(source, /flow\(rest, palm, palmTrail/)
  assert.equal(tree.material.uniforms.palmStrength.value, 0)
  assert.match(source, /gl_PointSize \*= 1\.0 \+ sparkle/)
  assert.equal(tree.material.defines.SNOW, undefined)
  assert.equal(snow.material.defines.SNOW, 1)
  const snowSource = snow.material.vertexShader.replace(/#ifdef SNOW([\s\S]*?)#else[\s\S]*?#endif/g, '$1')
  assert.match(snowSource, /brightness \*= reveal/)
  assert.doesNotMatch(snowSource, /swirlInfluence|wakeInfluence|rippleInfluence|pointerInfluence/)
})
