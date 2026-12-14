# Christmas Tree Memory

**圣诞树 Memory · A Little Christmas World**

[中文说明](README.zh-CN.md) · [Explore the synthetic Demo on GitHub Pages](https://yuchen-06.github.io/midnight-memories/) · [GitHub repository](https://github.com/YuChen-06/midnight-memories)

Christmas Tree Memory is an interactive winter world built around a particle Christmas tree. Follow the golden ribbon, discover five memory collections, open synthetic photographs and find a sealed invitation hanging among the ornaments.

The public edition uses fictional content only. Personal photographs, notes, music, PIN values and hostnames stay in ignored local configuration.

![The tree with hanging prints and five ribbon markers](docs/screenshots/tree.webp)

[Watch the tree, collection and invitation unfold](docs/screenshots/tour.mp4)

| Collection view | Photo viewer |
| --- | --- |
| ![A curved row of winter scenes](docs/screenshots/collection.webp) | ![A photo and note viewer](docs/screenshots/viewer.webp) |

## Features and controls

- A seeded 10,000-particle Christmas tree with a star, snowfall, lake and ambient lights.
- A satin golden ribbon carrying photo ornaments and five discoverable memory markers.
- A compact Memories index for keyboard access and WebGL fallback.
- A cinematic entrance that ignores accidental input and honors reduced motion.
- An invite letter with a hanging envelope, wax seal and staged paper reveal.
- An optional native audio player that loads only after an explicit Play action.
- A separate Personal build with local media, optional Soft PIN and no indexing.

| Action | How |
| --- | --- |
| Explore | Drag to orbit and scroll to zoom. The pause control stops idle motion. |
| Open a collection | Hover a gold marker for its name. Select it to unfold the memories. Select another marker to switch or select the active marker again to return to the tree. |
| Read a memory | Select a settled photo. Use the previous and next controls to browse the current collection. Escape closes one layer. |
| Open Memories | Tab to **Memories**, press Enter and move through the index with the keyboard. |
| Read the invitation | Select the hanging envelope or choose **Open invitation** from Memories. |
| Listen | Open the compact music control and choose Play. Audio has no autoplay. |

## Architecture

The project keeps one Vite application, one Three.js renderer and one scene. Vanilla TypeScript owns the application state, Three.js owns the tree and ornaments, GSAP owns interruptible transitions, and native HTML owns dialogs, focus and fallback reading.

Optional features load independently.

- Letter uses a deferred module and local typography.
- Music uses one native `HTMLAudioElement` with `preload="none"`.
- Soft PIN loads before the Personal manifest and scene.
- Motion Photo uses a still image with manual muted video playback and fallback.
- Personal media uses shared texture requests and bounded thumbnail residency.

See [the architecture document](docs/ARCHITECTURE.md) for lifecycle details and measured build information.

## Quick start

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open the local URL in desktop Chrome.

```sh
npm run check
npm test
npm run build
npm run preview
```

Browser checks use the installed Playwright Chromium executable when available.

```sh
npm run test:browser
```

The Nginx integration test is enabled by setting `NGINX_BINARY` to a trusted local Nginx executable.

## Builds

| Command | Content | Output |
| --- | --- | --- |
| `npm run build:demo` | Synthetic public Demo | `dist/` |
| `npm run build:pages` | Synthetic GitHub Pages artifact | `dist/` |
| `npm run build:sample` | Synthetic gated sample | `dist-sample/` |
| `npm run build:personal` | Ignored local Personal content | `dist-personal/` |

The public build uses only `src/content/demo.ts` and `src/content/experience.ts`. Personal and sample builds use separate aliases and output directories. GitHub Actions publishes only the synthetic Pages artifact.

## Personal content

Create the ignored local directory once.

```sh
test -e private || cp -R private.example private
```

Edit only the ignored copies.

- `private/manifest.ts` contains groups, titles, dates, notes, featured flags and media references.
- `private/config.ts` contains the invitation, music settings and optional Soft PIN.
- `private/` may contain local media and is excluded from public builds.

The Soft PIN is a lightweight experience gate. It is not authentication. Frontend configuration and direct media URLs remain inspectable.

## Personal media

The local media tool supports JPEG, PNG, WebP, AVIF and HEIC input. It uses ImageMagick to correct orientation, strip metadata from web variants, preserve aspect ratios and create hashed thumbnail, medium and full WebP files. Originals remain outside the generated web variants.

```sh
npm run personal:media -- prepare --input ./photos --output ./private/media
npm run personal:check
npm run build:personal
npm run preview:personal
```

The command creates a Manifest draft only when the destination does not exist. Review dates, titles, groups and notes before using the draft. Remote media must use HTTPS and allow anonymous CORS requests from the site origin. HEIC conversion happens offline because browser HEIC support is inconsistent.

Motion Photo entries may provide a still image, a video source and an optional timestamp. Video loads only when the viewer requests playback. Apple-specific Live Photo synchronization remains planned for a later milestone.

## Deployment

Deployment environments remain independent.

- GitHub Pages is the public synthetic Demo.
- Cloudflare Workers Static Assets is the Personal primary platform.
- Nginx on the VPS is the Personal backup platform.

Personal hostnames are local deployment inputs. They do not appear in public README files or public configuration. The public Wrangler config has no custom domain route. The Personal deployment script verifies the existing Worker mapping before uploading a version.

```sh
npm run build:demo
npx wrangler deploy --dry-run
npm run build:personal
npx wrangler --config wrangler.personal.jsonc deploy --dry-run
```

Read [the deployment and rollback guide](deploy/README.md) before any remote operation. Never upload `dist-personal/` to the public Demo Worker. Do not change DNS as part of a release.

## Privacy

The public repository contains synthetic media and synthetic notes only. Do not commit:

- `private/`
- `.env*`
- `.dev.vars*`
- `dist-personal/`
- Personal URLs, PINs, credentials or API tokens

`noindex`, `robots.txt`, a Soft PIN and Git ignores are not access control. Real privacy requires server-side authorization for both the site and the media origin.

## Inspiration and acknowledgements

The project distinguishes design inspiration, implementation studies and shipped assets in [docs/REFERENCES.md](docs/REFERENCES.md). The references inform visual direction and engineering decisions. They are not runtime dependencies.

## Roadmap

- M1 and M1.5 complete with the interactive tree and polished transitions.
- M2 and M2.1 complete with public release checks and isolated deployment preparation.
- M3 and M3.1 complete with letter, music, Soft PIN, Personal builds and immersive art direction.
- M3.2 covers local media intake, content authoring and production readiness.
- M4 covers mobile validation and Apple Live Photo compatibility.
- M5 keeps advanced gestures optional.

Read [the product requirements](docs/PRD.md), [the architecture](docs/ARCHITECTURE.md), [the references](docs/REFERENCES.md), [the roadmap](docs/ROADMAP.md) and [the deployment guide](deploy/README.md).

The project license is pending review. Third-party dependencies retain their own licenses.
