# Christmas Tree Memory

**圣诞树 Memory · A Little Christmas World**

[中文说明](README.zh-CN.md) · [Explore the current release on GitHub Pages](https://yuchen-06.github.io/midnight-memories/) · [Original Cloudflare demo](https://christmas.ychub.xyz/)

Give someone a little winter world to explore. Turn the tree over a midnight lake, follow a gold symbol to a collection of photographs, then look for the sealed envelope among the prints. The public edition uses 50 synthetic illustrations with fictional dates and notes.

![The tree with ten hanging prints and five ribbon markers](docs/screenshots/tree.webp)

[Watch the tree, collection and invitation unfold in 9 seconds](docs/screenshots/tour.mp4)

| First Snow | A memory and its note |
| --- | --- |
| ![A curved row of winter scenes](docs/screenshots/collection.webp) | ![The Porch Light with the reader open](docs/screenshots/viewer.webp) |

## Features and controls

The star lights up as 10,000 particles gather. A satin ribbon winds around the branches and ten prints settle into place. The 5.5-second introduction ignores accidental input. Enable reduced motion in your system to start immediately.

| Action | How |
| --- | --- |
| Explore | Drag to orbit, scroll to zoom or use the pause button to stop idle motion. |
| Open a collection | Hover a gold symbol for its name. Select it to unfold the photos below the tree. Choose another symbol to switch, or the same one to close. |
| Read a story | Select a print or choose **Open photo**. Use ← and → to browse. Escape closes one layer. **Back to tree** restores your view. |
| Navigate by keyboard | Tab to **Memories**, press Enter and Tab through the index. It also opens the reader without WebGL 2. |
| Read the letter | Select the wax seal or **Memories → Open invitation**. Skip the unfolding or close at any time. |
| Listen | Open the music control and choose Play to request the original 24-second synthesized loop. Seek, adjust volume, mute, repeat or collapse the widget. |

![A sample invitation with an editable date, location and signature](docs/screenshots/letter.webp)

## Architecture

Vite builds a vanilla TypeScript app for desktop Chrome. One Three.js scene handles orbit, picking and particles. GSAP animates the camera, prints and letter. Native HTML dialogs handle reading and focus. A shared startup function takes a typed content profile. Personal media stays in a separate build. See [architecture and measured bundle sizes](docs/ARCHITECTURE.md).

## Quick start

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
| `npm run build:demo` | Synthetic demo for Workers | `dist/` with relative URLs |
| `npm run build:pages` | Same artifact for GitHub Pages | `dist/` served at `/midnight-memories/` |
| `npm run build:sample` | Synthetic personal-mode test with a public test code | `dist-sample/` at `/` |
| `npm run build:personal` | Local personal manifest required | `dist-personal/` at `/` |

Pushes to `main` run checks and publish only the Pages artifact. The same public directory works at the root or a subpath with a trailing slash. Cloudflare runs independently. Personal hosting uses a separate Cloudflare Worker as primary and an isolated Nginx release on the VPS as backup. Both consume the same verified `dist-personal/`. See the [release and rollback guide](deploy/README.md) before uploading anything.

## Content and privacy

The default entry in `src/content/demo.ts` is the only manifest linked into the public build. Keep `public/` entirely synthetic. Vite copies every file there, including files the manifest never references.

Always start development with `npm run dev`. To try the gate, set `CTM_CONTENT=sample` in the ignored `.env.local` and restart Vite. Use the public test code in [`private.example/preview.ts`](private.example/preview.ts). The sample never reads `private/`. To start your own local build, copy the example **once**, keeping existing files intact.

```sh
test -e private || cp -R private.example private
npm run build:personal
npm run preview:personal
```

For live edits, set `CTM_CONTENT=personal` in `.env.local` and restart `npm run dev`. Remove the setting to return to the demo. Builds and previews ignore this setting. Only edit the ignored copies. Keep the checked-in examples synthetic.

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

Only featured thumbnails and the current page stay resident. Opening a photo loads its medium variant when present. **View full size** requests the original. For **Motion Photo** (`type: 'live-photo'`), add `photoSrc`, `videoSrc` and optional `photoTime` in seconds. The still remains available when native muted video playback fails. Motion loads only on explicit play. Apple LivePhotosKit and timestamp synchronization remain on the roadmap.

## Local Git workflow

Work from `main` with short-lived topic branches after the initial commit. Review `git status --short` before staging. Stage the intended files explicitly, including `package-lock.json` when dependencies change. Review `git diff --cached --stat` and `git diff --cached --check` and inspect any new media. Run the checks and preview before committing. Keep `.env*`, `private/`, local overrides and build output out of Git.

## Inspiration and acknowledgements

| Reference | What we studied |
| --- | --- |
| Timo8848 and moleculemmeng020425 | Spiral photo placement, particles and bloom |
| particle-cinema | Scene ownership and particle response |
| Canvas UI and React Bits | Reveals, ribbon profiles and card feedback |
| Envelope-reveal and 3D-Love-Letter | Seal timing, paper depth and folding |
| Cormorant Garamond, DM Sans and Caveat | Locally served typography under SIL OFL 1.1 |

[Pinned references](docs/REFERENCES.md) distinguish design inspiration, source studies and assets shipped with the project.

## Roadmap

M3.1 centers discovery on the tree. M3.2 covers real content and approved deployment hosts. Mobile and Apple media compatibility follow in M4. Gestures remain optional.

- [Product scope and acceptance](docs/PRD.md)
- [Scene, content and interaction design](docs/ARCHITECTURE.md)
- [Source references and adaptations](docs/REFERENCES.md)
- [Later milestones](docs/ROADMAP.md)

The project license is pending review. Third-party dependencies retain their own licenses.
