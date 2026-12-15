# Christmas Tree Memory

**A Little Christmas World** · An interactive 3D Christmas memory experience

[中文说明](README.zh-CN.md) · [Explore the synthetic Demo on GitHub Pages](https://yuchen-06.github.io/midnight-memories/) · [GitHub repository](https://github.com/YuChen-06/midnight-memories)

Christmas Tree Memory is an interactive winter world built around a particle Christmas tree. Follow the golden ribbon, discover five memory collections, open synthetic photographs and find a sealed invitation hanging among the ornaments.

The public edition uses fictional content only. Personal photographs, notes, music, PIN values and hostnames stay in ignored local configuration.

![The tree with hanging prints and five ribbon markers](docs/screenshots/tree.webp)

[Watch the 9-second tour of the tree, collection and invitation](docs/screenshots/tour.mp4)

| Collection view | Photo viewer |
| --- | --- |
| ![A curved row of winter scenes](docs/screenshots/collection.webp) | ![A photo and note viewer](docs/screenshots/viewer.webp) |

## Features and controls

- A seeded 10,000-particle Christmas tree with a star, snowfall, lake and ambient lights.
- A satin golden ribbon carrying photo ornaments and five discoverable memory markers.
- Move the pointer through the branches to stir a short trail of light. Hover a print to light its clasp and the ribbon above it.
- A compact Memories index for keyboard access and WebGL fallback.
- A cinematic entrance that ignores accidental input and honors reduced motion.
- An invite letter with a hanging envelope, wax seal and staged paper reveal.
- An optional native audio player that loads only after an explicit Play action.
- A separate Personal build with local media, optional Soft PIN and no indexing.

| Action | How |
| --- | --- |
| Explore | Drag to orbit and scroll to zoom. The pause control stops idle motion. |
| Open a collection | Hover a gold marker for its name. Select it to unfold the memories. Select another marker to switch or select the active marker again to return to the tree. |
| Read a memory | Select a hanging print or a settled card. The print expands before the note appears. Use ← and → to browse featured prints or the open collection. Escape returns to the same view. |
| Open Memories | Tab to **Memories**, press Enter and move through the index with the keyboard. |
| Read the invitation | Select the hanging envelope or choose **Open invitation** from Memories. Skip the unfolding or close the letter at any time. |
| Listen | Open the music control and choose Play. Seek, adjust volume, mute, repeat or collapse the player. |

![Sample invitation with an editable date, location and signature](docs/screenshots/letter.webp)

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

Open the URL printed by Vite in desktop Chrome. Keep development and preview servers on loopback.

```sh
npm run check
npm test
npm run build
npm run preview
```

For browser checks, run `npx playwright install chromium` once or set `PLAYWRIGHT_EXECUTABLE_PATH` to a compatible Chromium executable.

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

GitHub Pages hosts the public demo. GitHub Actions publishes the synthetic `build:pages` artifact at `/midnight-memories/`. The public build reads `src/content/demo.ts` and `src/content/experience.ts`. Keep `public/` entirely synthetic because Vite copies every file there, even if the manifest never references it.

## Personal content

Create the ignored local directory once.

```sh
test -e private || cp -R private.example private
```

Edit only the ignored copies. Keep `privateBuild` set to `true` in `private/config.ts`.

| Section in `private/config.ts` | Controls |
| --- | --- |
| `letter` | Set `enabled` to `false` to hide the envelope. Edit `title`, `greeting`, `body`, `invitationDate`, `invitationLocation`, optional `closing` and `signature`. |
| `music` | Set `enabled`, `src`, `title`, `loop` and `volume` from 0 to 1. Import a local track or use an HTTPS URL you have permission to share. |
| `softGate` | The template starts with `enabled` set to `false`. To enable the gate, set it to `true` and supply `pin` as a six-digit string to preserve leading zeros. |

`private/manifest.ts` must default-export a [Manifest](src/content/manifest.ts). Give groups and memories unique IDs and put at least one memory in each group. Each memory needs an existing `groupId`, `title`, `date` (`YYYY-MM-DD`), `note`, `featured`, `type`, `thumbnail` and full-size `image`. The `medium` image is optional.

For live editing, set `CTM_CONTENT=personal` in the ignored `.env.local` and restart `npm run dev`. To try the gate with synthetic content, use `CTM_CONTENT=sample` and the test code in [the sample config](private.example/preview.ts). Sample mode never reads `private/`. Remove the setting and restart to return to the demo. Builds and previews ignore this setting.

## Personal media

Keep originals outside the repository. Install ImageMagick 6 or 7 with decoding support for your images (JPEG, PNG, WebP, AVIF or HEIC). Replace `/outside/repo` with the source directory. Brackets mark optional arguments and show the default output paths.

```text
npm run personal:media -- prepare --input /outside/repo [--motion] [--output private/media] [--draft private/manifest.draft.ts]
```

- Both output paths must stay under `private/`. Preparation leaves originals intact, deduplicates byte-identical inputs and refuses to overwrite an existing draft. Choose a new `--draft` path for another import.
- ImageMagick corrects orientation and strips image metadata. The thumbnail, medium and full WebP variants preserve aspect ratio and cap the longest edge at 320, 960 and 2400 pixels respectively. Smaller images are never enlarged.
- Only `--motion` includes matching MOV or MP4 files with the same base name as a still. **Videos are copied unchanged, including metadata that may reveal location or recording time.** Review them before sharing.

Review the draft before using it. Each date comes from the file modification time (`mtime`) in UTC and may differ from the capture date. Check titles, groups, notes and featured selections too. Merge entries manually into an existing manifest, or use the entire default draft by putting this line in `private/manifest.ts`.

```ts
export { default } from './manifest.draft'
```

For manual entries, [import local files](private.example/manifest.ts) or use HTTPS URLs. For cross-origin media, allow anonymous CORS requests from the site origin on both redirects and final responses. Use `Access-Control-Allow-Origin: *` only for intentionally public files.

For Motion Photo, set `type` to `'live-photo'` and supply `photoSrc`, `videoSrc` and optionally `photoTime` in seconds. The viewer loads muted video only on explicit play and keeps the still available if playback fails. Apple Live Photo synchronization is planned for M4.

## Preview and deployment

```sh
npm run personal:check
npm run preview:personal
```

`personal:check` validates the content, builds `dist-personal/` once and writes the Git-ignored `.ctm-personal.sha256` checksum file. Preview or deploy that same build without rebuilding. Run the check again after changes.

Personal hosting uses Cloudflare Workers Static Assets as the primary target and Nginx on a VPS as backup. Keep hostnames local. Never publish `dist-personal/` to GitHub Pages. Read the [deployment and rollback guide](deploy/README.md) before uploading. Leave DNS unchanged during releases.

## Privacy

Keep these files and values out of Git.

- `private/`
- `.env*`
- `.dev.vars*`
- `dist-personal/`
- `.ctm-personal.sha256`
- Personal URLs, PINs, credentials or API tokens

Deleting or ignoring a file does not remove earlier copies from Git history. Review history before publishing and rotate any exposed credentials.

The Soft PIN delays loading the manifest and scene. Visitors can still inspect frontend settings and share direct media URLs. Neither the PIN nor `noindex` or `robots.txt` restricts access. Enforce server-side authorization on both the site and the media origin.

## Inspiration and acknowledgements

| Reference | What we studied or used |
| --- | --- |
| Timo8848 and moleculemmeng020425 | Spiral photo placement, particles and bloom |
| particle-cinema | Scene organization and particle response |
| Canvas UI and React Bits | Reveals, ribbon profiles and card feedback |
| KD-Long and Wlarskog | Pointer projection and experimental input handling |
| Envelope-reveal and 3D-Love-Letter | Seal timing, paper depth and folding |
| Cormorant Garamond, DM Sans and Caveat | Locally served fonts under SIL OFL 1.1 |

[Pinned references](docs/REFERENCES.md) distinguish design inspiration, implementation studies and assets shipped with the project.

## Roadmap

- M1 and M1.5 complete with the interactive tree and polished transitions.
- M2 and M2.1 complete with public release checks and isolated deployment preparation.
- M3 and M3.1 complete with letter, music, Soft PIN, Personal builds and immersive art direction.
- M3.2 is complete with local media intake, file-based content authoring and production-readiness checks.
- M3.3 adds continuous photo transitions, interactive lights and more legible invitations.
- M3.4 awaits personal media, notes, invitation text, licensed music and verified deployment targets.
- M4 covers mobile validation and Apple Live Photo compatibility.
- M5 includes an isolated [Worker experiment](docs/ARCHITECTURE.md#hand-control-boundary) with synthetic frames. The app never requests camera access.

Read [the product requirements](docs/PRD.md), [the architecture](docs/ARCHITECTURE.md), [the references](docs/REFERENCES.md), [the roadmap](docs/ROADMAP.md) and [the deployment guide](deploy/README.md).

The project license is pending review. Third-party dependencies retain their own licenses.
