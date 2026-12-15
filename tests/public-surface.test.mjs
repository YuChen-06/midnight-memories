import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = file => readFileSync(file, 'utf8')
const pkg = JSON.parse(read('package.json'))
const guides = ['README.md', 'README.zh-CN.md'].map(file => [file, read(file)])

test('package and lockfile agree on the release version', () => {
  const lock = JSON.parse(read('package-lock.json'))
  assert.ok(pkg.version)
  assert.equal(lock.version, pkg.version)
  assert.equal(lock.packages[''].version, pkg.version)
})

test('both READMEs document the same available npm scripts', () => {
  const commands = guides.map(([file, source]) => {
    const scripts = new Set()
    for (const [, run, shortcut] of source.matchAll(/\bnpm\s+(?:run(?:-script)?\s+([\w:.-]+)|(test|start|stop|restart)\b)/g)) {
      assert.ok(Object.hasOwn(pkg.scripts, run ?? shortcut), `${file} references an unknown script`)
      scripts.add(run ?? shortcut)
    }
    assert.ok(scripts.has('build:pages'), `${file} must document the Pages build`)
    return scripts
  })
  assert.deepEqual(commands[0], commands[1])
})

for (const [file, source] of guides) {
  test(`${file} links only to GitHub and uses current controls`, () => {
    assert.ok(/https:\/\/[a-z0-9-]+\.github\.io\/midnight-memories\//i.test(source), 'Missing Pages demo')
    assert.ok(!/Cloudflare demo|Cloudflare 原版演示|wrangler deploy/i.test(source), 'Obsolete public deployment')
    assert.ok(!/skip[ -]?intro|跳过(?:开场|片头|入场|序章)/i.test(source), 'Obsolete intro control')
    for (const [url] of source.matchAll(/https?:\/\/[^\s)>"']+/gi)) {
      assert.ok(/^https:\/\/(?:github\.com\/|[a-z0-9-]+\.github\.io\/)/.test(url), 'Non-public URL')
    }
  })
}

test('the public workflow deploys the Pages build only', () => {
  const workflow = read('.github/workflows/pages.yml')
  assert.ok(/\bnpm run build:pages\b/.test(workflow))
  assert.ok(/actions\/deploy-pages@/.test(workflow))
  assert.ok(!/wrangler(?:-action|\s+deploy)|npm run deploy\b|dist-personal/.test(workflow))
})

test('Demo Wrangler config contains no private deployment settings', () => {
  const source = read('wrangler.jsonc')
  let config
  try {
    config = JSON.parse(source)
  } catch {
    assert.fail('Invalid Demo Wrangler config')
  }
  assert.ok(!/"(?:routes?|account_id|zone_id|vars|secrets)"\s*:|https?:\/\//i.test(source), 'Private deployment settings')
  assert.ok(config.workers_dev === true)
  assert.ok(config.assets?.directory === './dist')
})
