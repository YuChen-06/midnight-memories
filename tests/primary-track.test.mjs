import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepareTrack, trackRecord, stageTrack } from '../deploy/primary-track.mjs'

test('protected track is an explicit single, stripped, frozen asset outside public builds', t => {
  const dir = mkdtempSync(join(tmpdir(), 'test-score-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  assert.equal(trackRecord(''), undefined)
  const pack = join(dir, 'pack')
  prepareTrack('public/demo/snowfall.mp3', 'Snow', pack)
  const record = trackRecord(pack)
  const assets = join(dir, 'assets')
  stageTrack(pack, assets, record)
  assert.equal(JSON.parse(readFileSync(join(assets, 'score.json'))).title, 'Snow')
  assert.ok(!existsSync('public/score.mp3'))
  assert.throws(() => stageTrack(pack, assets, record))
  assert.throws(() => trackRecord('public'))
  const song = join(pack, 'score.mp3')
  writeFileSync(song, 'changed')
  assert.throws(() => trackRecord(pack))
  rmSync(song)
  symlinkSync(join(dir, 'assets/score.mp3'), song)
  assert.throws(() => trackRecord(pack))
})
