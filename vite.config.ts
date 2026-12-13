import { defineConfig } from 'vite'
import { appendFileSync } from 'node:fs'
import { join } from 'node:path'

export default defineConfig(({ mode }) => {
  const personal = mode === 'personal'
  const pages = mode === 'pages'
  return {
    base: pages ? '/midnight-memories/' : '/',
    envDir: personal ? undefined : false,
    envPrefix: personal ? 'VITE_' : [],
    plugins: [{
      name: 'fingerprinted-cache-headers',
      writeBundle(output, bundle) {
        if (personal || pages || !output.dir) return
        const rules = Object.keys(bundle)
          .filter(file => /^assets\/.+-[\w-]{8}\.(js|css|woff2?)$/.test(file))
          .map(file => `\n/${file}\n  Cache-Control: public, max-age=31536000, immutable\n`)
        appendFileSync(join(output.dir, '_headers'), rules.join(''))
      },
    }],
    resolve: {
      alias: { '#memories': personal ? '/private/manifest.ts' : '/src/content/demo.ts' },
    },
    build: {
      outDir: personal ? 'dist-personal' : 'dist',
      rolldownOptions: {
        output: {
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
