import { defineConfig } from 'vite'
import { copyFileSync, createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { reader } from './tools/reader.ts'
import { handAssets } from './tools/hand-assets.ts'
import { parseEnv } from 'node:util'
import { basename, join, resolve } from 'node:path'

function handSource(file: string) {
  return join(file.endsWith('.task') ? 'public/hand-v1' : 'node_modules/@mediapipe/tasks-vision', file)
}

export function readDevContent(
  root: string,
  mode: string,
  command: 'build' | 'serve',
  isPreview: boolean,
) {
  if (command !== 'serve' || mode !== 'development' || isPreview) return undefined
  let env
  try {
    env = parseEnv(readFileSync(join(root, '.env.local'), 'utf8'))
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return undefined
    throw error
  }
  if (env.CTM_CONTENT === undefined) return undefined
  if (env.CTM_CONTENT !== 'personal' && env.CTM_CONTENT !== 'sample') {
    throw new Error('CTM_CONTENT must be personal or sample')
  }
  return env.CTM_CONTENT
}

export default defineConfig(({ mode, command, isPreview }) => {
  let selected = mode === 'personal' ? 'personal' : mode === 'sample' ? 'sample' : undefined
  selected ??= readDevContent(resolve(), mode, command, isPreview ?? false)
  const sample = selected === 'sample'
  const privateContent = selected === 'personal'
  const personal = sample || privateContent
  const primary = mode === 'primary'
  const localTrack = !personal && command === 'serve' && !isPreview && mode === 'development' &&
    existsSync('.env.local') && parseEnv(readFileSync('.env.local', 'utf8')).CTM_LOCAL_TRACK
  const content = sample ? '/private.example' : '/private'
  return {
    base: personal ? '/' : './',
    envDir: false,
    envPrefix: [],
    server: {
      fs: {
        deny: [
          '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
          '.dev.vars*', '**/dist-personal/**', ...(privateContent ? [] : ['**/private/**']),
        ],
      },
    },
    plugins: [{
      name: 'content-boundaries',
      enforce: 'pre',
      configureServer(server) {
        if (personal) return
        if (localTrack) server.middlewares.use('/local-track.mp3', (request, response) => {
          const local = ['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress ?? '')
          response.setHeader('Cache-Control', 'private, no-store')
          response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
          if (!local || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(request.headers.host ?? '') ||
            request.headers['sec-fetch-site'] !== 'same-origin' || request.method !== 'GET' ||
            !localTrack.endsWith('.mp3') || !existsSync(localTrack)) {
            response.writeHead(404).end()
            return
          }
          const size = statSync(localTrack).size
          const range = request.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
          const start = Number(range?.[1] || 0)
          const end = Math.min(size - 1, Number(range?.[2] || size - 1))
          if (start > end) {
            response.writeHead(416, { 'Content-Range': `bytes */${size}` }).end()
            return
          }
          if (range) response.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
          response.writeHead(range ? 206 : 200, {
            'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1,
          })
          const stream = createReadStream(localTrack, { start, end })
          response.on('close', () => stream.destroy())
          stream.on('error', () => response.destroy()).pipe(response)
        })
        server.middlewares.use('/hand-v1', (request, response, next) => {
          const file = request.url?.slice(1) ?? ''
          if (!handAssets.has(file)) return next()
          response.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm'
            : file.endsWith('js') ? 'text/javascript' : 'application/octet-stream')
          response.end(readFileSync(handSource(file)))
        })
      },
      load(id) {
        if (localTrack && id === resolve('src/content/experience.ts')) {
          const music = { src: '/local-track.mp3', title: basename(localTrack, '.mp3') }
          return readFileSync(id, 'utf8') + `\nObject.assign(demoExperience.music, ${JSON.stringify(music)})\n`
        }
        if (!privateContent && ['private', 'dist-personal'].some(dir => id.startsWith(resolve(dir) + '/'))) {
          this.error('Private files cannot be imported in public or sample builds')
        }
        if (personal && id.startsWith(resolve('src/content/demo.ts'))) {
          this.error('The personal build requires its own manifest')
        }
      },
      transformIndexHtml(html) {
        if (personal || command !== 'build') html = html.replace(/<a id="startup-read"[^>]+>直接阅读<\/a>/, '')
        if (!personal && !primary) return html
        if (primary) return [{ tag: 'meta', attrs: { name: 'experience', content: 'primary' } }]
        if (personal) return { html, tags: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow, noarchive' } }] }
      },
      writeBundle(output, bundle) {
        if (!output.dir) return
        for (const asset of Object.values(bundle)) {
          if (asset.type !== 'chunk' || !/getUserMedia|mediaDevices/i.test(asset.code)) continue
          const owners = asset.moduleIds.filter(id => id.endsWith('.ts'))
          if (asset.name !== 'connect' || !owners.some(id => id.endsWith('/hand-control/connect.ts')) ||
            owners.some(id => !/\/features\/hand-control\/(connect|HandControl|frames|landmarks|warmup)\.ts$/.test(id))) {
            this.error('Unreviewed camera module')
          }
        }
        const notices = [
          'node_modules/@fontsource/cormorant-garamond/LICENSE',
          'node_modules/@fontsource/dm-sans/LICENSE',
          'src/features/letter/Caveat-OFL.txt',
          'src/styles/WenKai-OFL.txt',
        ].map(file => readFileSync(file, 'utf8'))
        writeFileSync(join(output.dir, 'font-licenses.txt'), notices.join('\n\n'))
        copyFileSync('node_modules/three/LICENSE', join(output.dir, 'three-license.txt'))
        let headers = readFileSync('public/_headers', 'utf8')
        if (personal) {
          headers = headers.replace('camera=(self)', 'camera=()')
          for (const file of ['midnight.webp', 'star.svg']) copyFileSync(`public/${file}`, join(output.dir, file))
          writeFileSync(join(output.dir, 'robots.txt'), 'User-agent: *\nDisallow: /\n')
          headers = headers.replace('/*\n', '/*\n  X-Robots-Tag: noindex, nofollow, noarchive\n')
            .replace('/demo/*', '/media/*')
          headers += '\n/versioned/*\n  Cache-Control: public, max-age=31536000, immutable\n'
        } else {
          writeFileSync(join(output.dir, 'read.html'), reader())
          writeFileSync(join(output.dir, 'robots.txt'), 'User-agent: *\nAllow: /\n')
          mkdirSync(join(output.dir, 'hand-v1/wasm'), { recursive: true })
          for (const file of handAssets.keys()) {
            copyFileSync(handSource(file), join(output.dir, 'hand-v1', file))
            headers += `\n/hand-v1/${file}\n  Cache-Control: public, max-age=31536000, immutable\n`
          }
        }
        const rules = Object.keys(bundle)
          .filter(file => /^assets\/.+-[\w-]{8}\.(js|css|woff2?)$/.test(file))
          .map(file => `\n/${file}\n  Cache-Control: public, max-age=31536000, immutable\n` +
            (file.startsWith('assets/hand.worker-') ? "  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'\n" : ''))
        writeFileSync(join(output.dir, '_headers'), headers + rules.join(''))
      },
    }],
    resolve: {
      alias: {
        '#memories': personal ? `${content}/manifest.ts` : '/src/content/demo.ts',
        '#experience': sample ? `${content}/preview.ts` : personal ? `${content}/config.ts` : '/src/content/experience.ts',
        '#entry': personal ? '/src/personal.ts' : '/src/demo.ts',
      },
    },
    build: {
      outDir: selected ? `dist-${selected}` : primary || mode === 'demo' ? `dist-${mode}` : 'dist',
      copyPublicDir: !personal,
      assetsInlineLimit: 0,
      rolldownOptions: {
        output: {
          assetFileNames: asset => /\.(?:avif|webp|png|jpe?g|mov|mp4|mp3|wav|m4a|ogg)$/i.test(asset.names[0])
            ? 'versioned/[hash][extname]' : 'assets/[name]-[hash][extname]',
          codeSplitting: {
            groups: [
              { name: 'connect', test: /features\/hand-control\/(connect|HandControl|frames|landmarks)\.ts$/ },
              { name: 'three-core', test: /three\.core\.js$/ },
              { name: 'three-renderer', test: /three\.module\.js$/ },
            ],
          },
        },
      },
    },
  }
})
