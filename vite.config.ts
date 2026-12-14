import { defineConfig } from 'vite'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export default defineConfig(({ mode }) => {
  const sample = mode === 'sample'
  const personal = mode === 'personal' || sample
  const content = sample ? '/private.example' : '/private'
  const pages = mode === 'pages'
  return {
    base: pages ? '/midnight-memories/' : '/',
    envDir: false,
    envPrefix: [],
    server: {
      fs: {
        deny: [
          '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
          '.dev.vars*', '**/dist-personal/**', ...(mode === 'personal' ? [] : ['**/private/**']),
        ],
      },
    },
    plugins: [{
      name: 'content-boundaries',
      enforce: 'pre',
      load(id) {
        if (mode !== 'personal' && ['private', 'dist-personal'].some(dir => id.startsWith(resolve(dir) + '/'))) {
          this.error('Private files cannot be imported in public or sample builds')
        }
        if (personal && id.startsWith(resolve('src/content/demo.ts'))) {
          this.error('The personal build requires its own manifest')
        }
      },
      transformIndexHtml() {
        if (personal) return [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow, noarchive' } }]
      },
      writeBundle(output, bundle) {
        if (pages || !output.dir) return
        let headers = readFileSync('public/_headers', 'utf8')
        if (personal) {
          for (const file of ['midnight.webp', 'star.svg']) copyFileSync(`public/${file}`, join(output.dir, file))
          writeFileSync(join(output.dir, 'robots.txt'), 'User-agent: *\nDisallow: /\n')
          headers = headers.replace('/*\n', '/*\n  X-Robots-Tag: noindex, nofollow, noarchive\n')
            .replace('/demo/*', '/media/*')
          headers += '\n/versioned/*\n  Cache-Control: public, max-age=31536000, immutable\n'
        }
        const rules = Object.keys(bundle)
          .filter(file => /^assets\/.+-[\w-]{8}\.(js|css|woff2?)$/.test(file))
          .map(file => `\n/${file}\n  Cache-Control: public, max-age=31536000, immutable\n`)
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
      outDir: sample ? 'dist-sample' : personal ? 'dist-personal' : 'dist',
      copyPublicDir: !personal,
      assetsInlineLimit: 0,
      rolldownOptions: {
        output: {
          assetFileNames: asset => /\.(?:avif|webp|png|jpe?g|mov|mp4|mp3|wav|m4a|ogg)$/i.test(asset.names[0])
            ? 'versioned/[hash][extname]' : 'assets/[name]-[hash][extname]',
          codeSplitting: {
            groups: [
              { name: 'three-core', test: /three\.core\.js$/ },
              { name: 'three-renderer', test: /three\.module\.js$/ },
            ],
          },
        },
      },
    },
  }
})
