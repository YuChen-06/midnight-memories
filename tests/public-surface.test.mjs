import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

test('public README and Demo Wrangler config expose only public entry points', () => {
  for (const file of ['README.md', 'README.zh-CN.md']) {
    const source = readFileSync(file, 'utf8')
    assert.doesNotMatch(source, /Cloudflare demo|Cloudflare 原版演示/i)
    for (const url of source.matchAll(/https?:\/\/[^\s)>"']+/g)) {
      assert.match(url[0], /^https:\/\/(?:github\.com\/|[a-z0-9-]+\.github\.io\/)/, `${file} contains a non-public URL`)
    }
  }
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
  assert.equal(config.routes, undefined)
  assert.equal(config.route, undefined)
  assert.equal(config.workers_dev, true)
})
