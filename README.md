# Christmas Tree Memory

**圣诞树 Memory · A Little Christmas World**

[Explore the public demo](https://christmas.ychub.xyz/)

Explore a particle tree over a winter lake, unfold a collection from its ribbon and read the stories behind the hanging prints. All 50 illustrations, dates and notes are synthetic. Built with TypeScript, Vite, Three.js and GSAP for desktop Chrome.

![The tree with ten hanging prints and five ribbon markers](docs/screenshots/tree.webp)

| First Snow | A memory and its note |
| --- | --- |
| ![A curved row of winter scenes](docs/screenshots/collection.webp) | ![The Porch Light with the reader open](docs/screenshots/viewer.webp) |

## Local development

Use Node.js 24 and npm. In the project directory, run the following commands.

```sh
npm ci
npm run dev
```

Open the local URL in desktop Chrome. Watch the entrance or choose **Skip Intro**. Drag to orbit, scroll to zoom and click a print or gold symbol. Choose a collection again to fold it away or select another to switch directly. Keyboard users can reach every memory through the collection buttons and **Open photo**. Arrow keys change photos. Escape closes one layer at a time. The top buttons control motion, help and fullscreen.

```sh
npm run check
npm test
npm run build
npm run preview
```

`check` runs TypeScript. Node tests cover navigation, GSAP interruptions, texture lifetime, deterministic geometry and content isolation. `build` also runs the type checker. `preview` serves the production build from `dist/`.

For browser tests run `npx playwright install chromium` once, then `npm run test:browser`. Alternatively set `PLAYWRIGHT_EXECUTABLE_PATH` to a compatible Chromium executable. The test builds Pages into a temporary directory, serves it on loopback and exercises WebGL, keyboard focus, asset requests and reload recovery.

## Builds and hosting

| Command | Content | Output and base |
| --- | --- | --- |
| `npm run build:demo` | Synthetic demo for Workers or Nginx | `dist/` at `/` |
| `npm run build:pages` | Synthetic GitHub Pages demo | `dist/` at `/midnight-memories/` |
| `npm run build:personal` | Local personal manifest required | `dist-personal/` at `/` |

Pushes to `main` run checks and publish the Pages build. Cloudflare deployment is independent. Follow the [release and rollback guide](deploy/README.md) before publishing. The two public builds share `dist/`, so always rebuild for the destination.

## Content and privacy

The default entry in `src/content/demo.ts` is the only manifest linked into the public build. Keep `public/` entirely synthetic. Vite copies every file there, including files the manifest never references.

For a personal build, default-export a `Manifest` from the ignored `private/manifest.ts`. Import personal assets from that ignored directory. Run `npm run dev -- --mode personal` or `npm run build:personal`. Keep dev servers on loopback. Anyone with access to a served build can inspect its bundled settings and retrieve its media. Never embed credentials in the frontend.

## Local Git workflow

Work from `main` with short-lived topic branches after the initial commit. Review `git status --short` before staging. Stage the intended files explicitly, including `package-lock.json` when dependencies change. Review `git diff --cached --stat` and `git diff --cached --check` and inspect any new media. Run the checks and preview before committing. Keep `.env*`, `private/`, local overrides and build output out of Git.

## Project notes

- [Product scope and acceptance](docs/PRD.md)
- [Scene, content and interaction design](docs/ARCHITECTURE.md)
- [Source references and adaptations](docs/REFERENCES.md)
- [Later milestones](docs/ROADMAP.md)

The project license is pending review. Third-party dependencies retain their own licenses.
