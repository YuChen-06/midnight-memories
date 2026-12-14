# Christmas Tree Memory

**圣诞树 Memory · A Little Christmas World**

[中文说明](README.zh-CN.md) · [GitHub Pages](https://yuchen-06.github.io/midnight-memories/) · [Cloudflare demo](https://christmas.ychub.xyz/)

Explore a particle tree over a winter lake, unfold a collection from its ribbon and read the stories behind the hanging prints. All 50 illustrations, dates and notes are synthetic. Built with TypeScript, Vite, Three.js and GSAP for desktop Chrome.

![The tree with ten hanging prints and five ribbon markers](docs/screenshots/tree.webp)

| First Snow | A memory and its note |
| --- | --- |
| ![A curved row of winter scenes](docs/screenshots/collection.webp) | ![The Porch Light with the reader open](docs/screenshots/viewer.webp) |

## Explore the scene

- Watch 10,000 seeded particles gather into a tree. The star, flat gold ribbon and ten Polaroids settle over the lake. Use **Skip Intro** or the system reduced-motion preference for an immediate start.
- Drag to orbit and scroll to zoom. Idle rotation resumes after a short pause. Pause motion in the top toolbar. The reader also works without WebGL 2.
- Pick one of five gold markers or use the matching collection button. Switch collections directly, select the same one to fold it away or use **Back to tree**. **Open photo** reaches each page by keyboard. Arrow keys move through the collection. Escape closes one layer.
- Select the sealed envelope or **Open invitation**. Skip its unfolding or close it at any time. The camera and keyboard focus return to where you left them.
- Open the music control, then choose **Play**. The player supports seeking, volume, mute and repeat. The demo track is a 24-second original synthesized loop. No audio is requested on arrival.

![A sample invitation with an editable date, location and signature](docs/screenshots/letter.webp)

## Local development

Use Node.js 24 and npm. In the project directory, run the following commands.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite in desktop Chrome. Keep development and preview servers on loopback.

```sh
npm run check
npm test
npm run build
npm run preview
```

`check` runs TypeScript. Node tests cover navigation, GSAP interruptions, texture lifetime, deterministic geometry and content isolation. `build` also runs the type checker. `preview` serves the production build from `dist/`.

For browser tests run `npx playwright install chromium` once, then `npm run test:browser`. Alternatively set `PLAYWRIGHT_EXECUTABLE_PATH` to a compatible Chromium executable. Tests serve temporary Pages and synthetic personal builds on loopback. They exercise camera restoration, keyboard focus, audio, the gate, failed media and reload recovery. Set `NGINX_BINARY` to a trusted local Nginx executable to include the isolated TLS test in `npm test`.

## Builds and hosting

| Command | Content | Output and base |
| --- | --- | --- |
| `npm run build:demo` | Synthetic demo for Workers | `dist/` at `/` |
| `npm run build:pages` | Synthetic GitHub Pages demo | `dist/` at `/midnight-memories/` |
| `npm run build:sample` | Synthetic personal-mode test with a public test code | `dist-sample/` at `/` |
| `npm run build:personal` | Local personal manifest required | `dist-personal/` at `/` |

Pushes to `main` run checks and publish only the Pages artifact. Rebuild for the destination because both public targets share `dist/`. Cloudflare runs the demo independently. Personal hosting uses a separate Cloudflare Worker as primary and an isolated Nginx release on the VPS as backup. Both consume the same verified `dist-personal/`. See the [release and rollback guide](deploy/README.md) before uploading anything.

## Content and privacy

The default entry in `src/content/demo.ts` is the only manifest linked into the public build. Keep `public/` entirely synthetic. Vite copies every file there, including files the manifest never references.

Try `npm run dev -- --mode sample` with the synthetic code from [`private.example/preview.ts`](private.example/preview.ts). The sample never reads `private/`. To start your own local build, copy the example **once**, keeping existing files intact.

```sh
test -e private || cp -R private.example private
npm run build:personal
npm run preview:personal
```

For live edits, run `npm run dev -- --mode personal`. Only edit the ignored copies. Keep the checked-in examples synthetic.

| File | Personal settings |
| --- | --- |
| `private/config.ts` | Keep `privateBuild` true. Edit the letter title, greeting, body, invitation date and location, optional closing and signature. Disable the envelope with `letter.enabled`. |
| `private/config.ts` | Set `music.enabled`, `src`, `title`, `loop` and `volume` from 0 to 1. Use an imported track or a URL you have rights to share. |
| `private/config.ts` | Optional `softGate.enabled` and `softGate.pin` as a six-digit string, including any leading zeros. The template starts disabled. |
| `private/manifest.ts` | Default-export a [Manifest](src/content/manifest.ts). Use unique IDs, nonempty groups and an existing `groupId` for each memory. Supply `title`, `date` (`YYYY-MM-DD`), `note`, `featured`, `type`, `thumbnail`, optional `medium` and full `image`. |

The gate delays the personal manifest and 3D scene until unlock. The PIN, notes and frontend settings remain inspectable. Direct URLs can be shared. `noindex`, `robots.txt` and Git ignores provide no access control. For confidential material, enforce authorization on the site **and media origins** with Cloudflare Access or server-side checks. Never put passwords, tokens or signing keys in client code.

## Preparing photos

Import files from `private/` like the [example](private.example/manifest.ts), or supply HTTPS URLs. JPEG, PNG, WebP and browser-supported AVIF retain their proportions. For a host on another origin, allow anonymous CORS for the site origin on the images and redirects. Use `Access-Control-Allow-Origin: *` only for intentionally public files.

Keep originals offline. With ImageMagick and HEIC decoding available, these optional commands create separate copies, auto-orient them and strip metadata. Adjust the longest edge to suit the photos.

```sh
magick input.heic -auto-orient -strip -resize '320x320>' private/thumb.webp
magick input.heic -auto-orient -strip -resize '960x960>' private/medium.webp
magick input.heic -auto-orient -strip -quality 90 private/full.jpg
```

Only featured thumbnails and the current page stay resident. Opening a photo loads its medium variant when present. **View full size** requests the original. For `type: 'live-photo'`, add `photoSrc`, `videoSrc` and optional `photoTime` in seconds. The still remains available when native muted video playback fails. Motion loads only on explicit play. Apple-specific playback and timestamp synchronization remain on the roadmap.

## Local Git workflow

Work from `main` with short-lived topic branches after the initial commit. Review `git status --short` before staging. Stage the intended files explicitly, including `package-lock.json` when dependencies change. Review `git diff --cached --stat` and `git diff --cached --check` and inspect any new media. Run the checks and preview before committing. Keep `.env*`, `private/`, local overrides and build output out of Git.

## Project notes

- [Product scope and acceptance](docs/PRD.md)
- [Scene, content and interaction design](docs/ARCHITECTURE.md)
- [Source references and adaptations](docs/REFERENCES.md)
- [Later milestones](docs/ROADMAP.md)

The project license is pending review. Third-party dependencies retain their own licenses.
