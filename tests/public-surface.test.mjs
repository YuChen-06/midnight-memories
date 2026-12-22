import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = file => readFileSync(file, 'utf8')
const pkg = JSON.parse(read('package.json'))
const guides = ['README.md', 'README.zh-CN.md'].map(file => [file, read(file)])
const worker = 'https://tree.ychub.xyz/'
const pages = 'https://yuchen-06.github.io/midnight-memories/'
const screenshots = ['tree', 'collection', 'viewer', 'letter'].map(name => `docs/screenshots/${name}.webp`)

function publicUrl(url) {
  return url === worker || url === pages || /^https:\/\/github\.com\/[^\s\\]+$/.test(url)
}

test('the README allowlist excludes other origins and variants of the demo URLs', () => {
  assert.ok(publicUrl('https://github.com/YuChen-06/midnight-memories'))
  for (const url of [
    'https://other.github.io/midnight-memories/', 'https://yuchen-06.github.io/',
    'https://github.com.example.org/', 'https://github.com@example.org/', '//github.com/example',
    'https://christmas.ychub.xyz.example.org/', 'https://personal.example.org/',
  ]) assert.equal(publicUrl(url), false, url)
  for (const site of [worker, pages]) {
    const { host } = new URL(site)
    for (const variant of [
      site.replace('https:', 'http:'), site.replace('https://', 'https://user@'),
      site.replace(host, `${host}:443`),
      site.slice(0, -1), `${site}extra`, `${site}?query`, `${site}#fragment`,
    ]) assert.equal(publicUrl(variant), false, variant)
  }
})

test('package and lockfile agree on the release version', () => {
  const lock = JSON.parse(read('package-lock.json'))
  assert.ok(pkg.version)
  assert.equal(lock.version, pkg.version)
  assert.equal(lock.packages[''].version, pkg.version)
})

test('both languages offer the same public links and media', () => {
  const targets = guides.map(([, source]) => [...source.matchAll(/\]\(([^)]+)\)/g)]
    .map(match => match[1]).filter(link => !/^README(?:\.zh-CN)?\.md$/.test(link)).sort())
  assert.deepEqual(targets[0], targets[1])
})

for (const [file, source] of guides) {
  test(`${file} promotes the public Worker and links only to the two demos and GitHub`, () => {
    const links = [...source.matchAll(/\]\(([^)]+)\)/g)].map(match => match[1])
    assert.deepEqual(links.filter(link => link === worker || link === pages), [worker, pages])
    assert.match(source, /GitHub Pages (?:mirror|镜像)/)
    assert.match(source, /synthetic|合成/)
    for (const [url] of source.matchAll(/(?:[a-z][\w+.-]*:)?\/\/[^\s)>"']+/gi)) {
      assert.ok(publicUrl(url), 'Unexpected external URL')
    }
    for (const link of links) {
      if (publicUrl(link) || link === 'deploy/README.md') continue
      assert.match(link, /^(?:README(?:\.zh-CN)?\.md|docs\/(?:[\w-]+\.md|screenshots\/[\w.-]+))$/)
      assert.ok(existsSync(link), `Missing local link in ${file}`)
    }
    assert.ok(links.includes(file === 'README.md' ? 'README.zh-CN.md' : 'README.md'))
    assert.ok(links.includes('docs/REFERENCES.md'))
    assert.ok(links.includes('docs/screenshots/tour.mp4'))
    const images = [...source.matchAll(/!\[[^\]]+\]\(([^)]+)\)/g)].map(match => match[1])
    assert.deepEqual(images, screenshots)
  })

  test(`${file} presents the experience without private deployment details`, () => {
    assert.doesNotMatch(source, /```|~~~|\b(?:npx|pnpm|yarn|wrangler|git clone|cp -R|CTM_CONTENT)\b/i)
    assert.match(source, /npm ci.*npm run dev -- --mode demo/)
    assert.doesNotMatch(source.replace('deploy/README.md', ''), /\b(?:pin|softgate|privateBuild|dist(?:-personal|-sample)?|deploy)\b|(?:private(?:\.example)?|public)\/|\.env\b|部署|口令|密码/i)
    assert.doesNotMatch(source, /skip[ -]?intro|跳过(?:开场|片头|入场|序章)/i)
    assert.doesNotMatch(source, /\bMemories\b|pinch to choose|捏合选中|食指指向挂饰/)
    assert.match(source, /Tab.*Enter|Tab.*Enter/)
  })
}

test('the public workflow deploys the Pages build only', () => {
  const workflow = read('.github/workflows/pages.yml')
  assert.ok(/\bnpm run build:pages\b/.test(workflow))
  assert.ok(/actions\/deploy-pages@/.test(workflow))
  assert.ok(!/wrangler(?:-action|\s+deploy)|npm run deploy\b|dist-personal/.test(workflow))
})

test('Demo Wrangler config contains no private deployment settings', () => {
  assert.ok(!existsSync('wrangler.jsonc'))
  const source = read('wrangler.tree.jsonc')
  let config
  try {
    config = JSON.parse(source)
  } catch {
    assert.fail('Invalid Demo Wrangler config')
  }
  assert.ok(!/"(?:account_id|zone_id|vars|secrets)"\s*:|https?:\/\//i.test(source), 'Private deployment settings')
  assert.ok(config.workers_dev === false && config.preview_urls === false)
  assert.deepEqual(config.routes, [{ pattern: new URL(worker).hostname, custom_domain: true }])
  assert.ok(config.assets?.directory === './dist-demo')
})
