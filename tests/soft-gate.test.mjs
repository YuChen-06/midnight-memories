import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createEntry } from '../src/features/soft-gate/entry.ts'

const pin = '012345'

test('wrong attempts clear all digits, a leading zero works and unlock happens once', () => {
  const { press } = createEntry(pin)
  assert.deepEqual([...'999999'].map(press).at(-1), { count: 0, wrong: true, unlocked: false })
  const results = [...pin].map(press)
  assert.deepEqual(results.map(result => result.count), [1, 2, 3, 4, 5, 6])
  assert.equal(results.filter(result => result.unlocked).length, 1)
  assert.equal(press('Escape'), undefined)
  assert.equal(press('1'), undefined)
})

test('only individual digits count and editing never leaks the entry', () => {
  const { press } = createEntry(pin)
  assert.equal(press('12'), undefined)
  assert.equal(press('0').count, 1)
  assert.deepEqual(press('1'), { count: 2, wrong: false, unlocked: false })
  assert.equal(press('Backspace').count, 1)
  assert.equal(press('Escape').count, 0)
  assert.equal(press('Backspace').count, 0)
})

test('invalid PINs fail closed', () => {
  for (const value of ['', '12345', '1234567', '12a456', undefined, 123456]) {
    const entry = createEntry(value)
    assert.equal(entry.available, false)
    assert.equal(entry.press('0'), undefined)
  }
})
