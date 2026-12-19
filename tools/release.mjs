import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { lstatSync } from 'node:fs'
import { inventory } from '../deploy/demo.mjs'

const env = { ...process.env, MM_PAGES_BUILT: '1', MM_PRIMARY_BUILT: '1', WRANGLER_SEND_METRICS: 'false' }
function run(...args) {
  console.time(args.join(' '))
  execFileSync(args[0], args.slice(1), { stdio: 'inherit', env })
  console.timeEnd(args.join(' '))
}

run('npm', 'run', 'check')
run('npm', 'test')
for (const mode of ['sample', 'demo', 'primary', 'pages']) {
  const dir = mode === 'pages' ? 'dist' : 'dist-' + mode
  assert(!lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink(), 'Unsafe build directory')
  run('npm', 'run', 'build:' + mode)
}
const snapshot = () => ['demo', 'pages', 'primary'].map(target => inventory(target))
const frozen = snapshot()
console.log(frozen)
run('npm', 'run', 'deploy:demo', '--', '--check-built')
run('node', '--test', 'tests/pages-built.mjs')
run('npm', 'run', 'test:browser')
run('npm', 'run', 'test:mobile')
run('node', '--test', 'tests/hand-worker.mjs')
run('npm', 'run', 'test:interaction')
run('node', '--test', 'tests/primary-browser.mjs')
assert.deepEqual(snapshot(), frozen, 'Checkout or release artifacts changed during verification')
