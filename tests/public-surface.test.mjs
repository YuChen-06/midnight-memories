import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = file => readFileSync(file, 'utf8')
const pkg = JSON.parse(read('package.json'))
const guides = ['README.md', 'README.en.md'].map(file => [file, read(file)])
const worker = 'https://tree.ychub.xyz/'
const pages = 'https://yuchen-06.github.io/midnight-memories/'
const tour = 'docs/screenshots/tour.gif'
const movie = 'docs/screenshots/tour.mp4'
const download = `https://raw.githubusercontent.com/YuChen-06/midnight-memories/main/${movie}`
const screenshots = ['collection', 'viewer', 'letter'].map(name => `docs/screenshots/${name}.webp`)

function publicUrl(url) {
  return url === worker || url === pages || url === download || url === 'https://github.com/YuChen-06/midnight-memories'
}

test('the README allowlist excludes other origins and variants of the demo URLs', () => {
  assert.ok(publicUrl('https://github.com/YuChen-06/midnight-memories'))
  for (const url of [
    'https://other.github.io/midnight-memories/', 'https://yuchen-06.github.io/',
    'https://github.com.example.org/', 'https://github.com@example.org/', '//github.com/example',
    'https://christmas.ychub.xyz.example.org/', 'https://personal.example.org/',
  ]) assert.equal(publicUrl(url), false, url)
  for (const site of [worker, pages, download]) {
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

test('the default README is Chinese and the former Chinese URL links to both editions', () => {
  const [chinese, english] = guides.map(([, source]) => source)
  assert.ok(chinese.startsWith('# Christmas Tree Memory\n\n中文 · [English](README.en.md)\n\n'))
  assert.ok(english.startsWith('# Christmas Tree Memory\n\n[中文](README.md) · English\n\n'))
  assert.match(chinese, /^## 从哪里开始$/m)
  assert.match(english, /^## Where to start$/m)
  assert.equal(read('README.zh-CN.md').trim(), '[中文首页](README.md) · [English](README.en.md)')
})

test('both languages offer the same public links and media', () => {
  const targets = guides.map(([, source]) => [...source.matchAll(/\]\(([^)]+)\)/g)]
    .map(match => match[1]).filter(link => !/^README(?:\.en)?\.md$/.test(link)).sort())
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
      if (publicUrl(link)) continue
      assert.match(link, /^(?:README(?:\.en)?\.md|docs\/(?:[\w-]+\.md|screenshots\/[\w.-]+))$/)
      assert.ok(existsSync(link), `Missing local link in ${file}`)
    }
    assert.ok(links.includes(file === 'README.md' ? 'README.en.md' : 'README.md'))
    assert.ok(links.includes('docs/REFERENCES.md'))
    assert.ok(links.includes('docs/AUTHOR.md'))
    assert.ok(links.includes('docs/screenshots/tree.webp'))
    assert.ok(links.includes(movie))
    const hero = source.match(/^\[!\[([^\]]+)\]\(([^)]+)\)\]\(([^)]+)\)$/m)
    assert.ok(hero && hero[2] === tour && hero[3] === download, 'Preview must download the HD film')
    const intro = source.slice(0, hero.index).trim().split('\n\n')
    assert.equal(intro.length, 3)
    assert.doesNotMatch(intro[2], /[\n\[<]/)
    assert.ok(hero.index < source.indexOf(worker) && source.indexOf(worker) < source.indexOf(pages))
    assert.doesNotMatch(source, /<(?:img|iframe|video|source|script|object|embed|link|style)\b/i)
    const images = [...source.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)]
    assert.ok(images.every(([, alt]) => alt.trim().length > 0))
    assert.deepEqual(images.map(([, , path]) => path), [tour, ...screenshots])
  })

  test(`${file} presents the experience without private deployment details`, () => {
    assert.doesNotMatch(source, /```|~~~|\b(?:npx|pnpm|yarn|wrangler|git clone|cp -R|CTM_CONTENT)\b/i)
    assert.match(source, /npm ci.*npm run dev -- --mode demo/)
    assert.doesNotMatch(source, /\b(?:pin|softgate|privateBuild|dist(?:-personal|-sample)?|deploy)\b|(?:private(?:\.example)?|public)\/|\.env\b|部署|口令|密码/i)
    assert.doesNotMatch(source, /skip[ -]?intro|跳过(?:开场|片头|入场|序章)/i)
    assert.doesNotMatch(source, /\bMemories\b|pinch to choose|捏合选中|食指指向挂饰/)
    assert.match(source, /Tab.*Enter/)
    assert.match(source, /Esc/)
    assert.match(source, /Node\.js 24/)
    assert.match(source, /WebGL.*直接阅读/)
    assert.match(source, /启用手势.*(?:本机处理|on your device)/)
    assert.match(source, /收起预览后摄像头仍在运行|Folding the preview leaves the camera on/)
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
