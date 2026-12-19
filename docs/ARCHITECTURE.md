# Christmas Tree Memory architecture

## Ownership

- `src/main.ts` loads local fonts, installs guarded preload recovery and boots `#entry`. Vite selects `#memories` and `#experience` at build time. Both entries provide the `RuntimeConfig` contract in `src/content/config.ts`. The shared `launch` runs the optional gate, resolves the scene and manifest, validates content and attaches cleanup to the entry's abort signal.
- `src/app/App.ts` connects the DOM and native dialogs to navigation. Labels and notes use text nodes. Icon markup uses a fixed set of paths.
- `src/app/Intro.ts` coordinates reveal uniforms, ribbon draw range, star scale and DOM opacity. The page starts inert. A GSAP ticker seeks the paused timeline using elapsed time so slow frames cannot stretch the input lock through lag smoothing. Completion releases the camera lock and DOM together. Reduced motion and WebGL fallback bypass the sequence. Initialization and thumbnail loading start immediately.
- `src/app/Navigation.ts` is the authoritative state model. It exposes `tree`, `group-opening`, `group-active`, `group-closing`, `memory-detail`, `letter` and `help` states while `src/scene/gallery/collection.ts` owns one interruptible collection timeline.
- `src/app/SceneManager.ts` owns one renderer, camera, composer, render loop, OrbitControls and pointer raycaster. UI changes cross this boundary through callbacks and `showGroup`, `setMotion`, `setModal` and `focusPhoto`. Scene code uses offscreen 2D textures for the star and markers.
- `src/config/scene.ts` holds the seed, counts, tree dimensions, idle delay and pixel ratio limit. `src/styles/main.css` styles the DOM independently of bloom.

## Visual layers

The lake, sky, forest and mountains are one locally generated scenic backdrop. The interactive foreground is 3D. A seeded generator places 10,000 points on drooping branch clusters with looser tips. Point attributes hold color, size, phase and brightness. The vertex shader animates breathing, twinkle and a spatial pulse. A second cloud handles snow and ambient motes.

The Champagne Satin style uses a tapered four-corner strip along a `CatmullRomCurve3`. A fixed-step Verlet solver pins every 24th node and bounds stretch, bending and displacement. It runs at 60 Hz on large screens and 30 Hz with half the nodes on medium screens. Compact screens and reduced motion keep the rest curve. Each update writes existing vertex buffers before positioning the photo hangers, markers and envelope on that same curve. One `InstancedMesh` carries gold flecks. Only hanging cords use tubes. The star has shaded facets and a camera-facing glow. The composer runs `RenderPass`, `UnrealBloomPass` and `OutputPass`.

## Interaction and resource lifetime

Featured cards hang from the ribbon. A raycast on release resolves the marker or frame. On a touch miss, the nearest eligible center within 22 CSS pixels can also activate. Movement over five CSS pixels (nine on touch), a second finger or pointer cancellation disarms the tap. Idle rotation resumes after 3.5 seconds. The toolbar bounds constrain the arc, which splits into two rows on narrow portrait screens.

Opening a group locks orbit and interpolates from the saved camera position to a wider view along the same direction. Cards start at the marker's current projection and unfold below the tree. Markers stay pickable during motion. Only settled cards accept clicks. A page holds up to ten, while the viewer navigates the entire group. Leaving the group clears the arc, releases non-featured textures and restores the saved view.

The keyboard-only jump entry opens the manifest-driven index and optional invitation. It is absent from the normal visual composition. Escape dismisses the popover before the underlying collection. Index actions return focus to the jump entry. With WebGL unavailable the same index opens the DOM reader directly.

The requested group drives the toolbar while the mounted marker identifies the cards still on screen. Interrupting a transition kills its timeline at its current progress. The next transition folds from there, swaps cards at zero width and unfolds the latest selection. Reversing to the mounted page reuses its meshes. Modal dialogs pause the collection timeline, retain the underlying phase and restore focus to the opener.

The thumbnail cache shares one material and one pending request per URL. Featured thumbnails stay resident. The current page adds at most ten others. On decode, pending prints fit the image proportionally. On failure the dark print remains and a later request may retry. Discarded prints are detached, obsolete image requests lose their handlers and source, and page textures are disposed. This bounds residency without an LRU. Remote images must allow anonymous CORS.

The cream envelope hangs from the ribbon by a curved thread and clasp. It shares the raycaster and modal lock. Entering `letter` reserves the dialog even while its code loads. One GSAP context animates camera position, target, seal, flap, paper and text. Temporary folded panels disappear before reading. CSS grain, inline winter artwork and two deferred font faces finish the sheet. Closing cancels the reveal and returns from the current progress. An abort signal clears listeners, restores the saved camera and lets focus return. When opened from a collection, the arc stays paused and the camera stays in place.

### Photo focus lifecycle

`SceneManager.focusPhoto(memory)` finds a featured ornament or mounted collection card. It hides that mesh and projects four corners through the active camera in CSS pixels. `App` moves the entire paper print from that center, scale and angle while the camera zooms slightly. The cached thumbnail remains visible until the larger image loads. Closing measures the return position again at the original zoom. The scene retains ownership of the mesh layout, including changes made during resize.

Switching stories releases the old card and cancels pending media work. When the new story has no visible card on the current page, the viewer fades back to the original page. Closing ignores further navigation until focus and camera state are restored.

The viewer stays a native dialog. It does not create another Three.js object, renderer or gallery dependency. `prefers-reduced-motion` enters the final layout immediately and still releases the focus state. Failed image variants keep the DOM controls available.

### Pointer field

`SceneManager` converts pointer coordinates into a camera-facing world plane. It smooths the position and velocity once per render frame, then writes shared uniforms to the tree particle shader and ribbon shader. The particle vertex shader calculates local influence and a short wake. Ornament hover uses the existing meshes and collection cards. No JavaScript loop mutates the particle buffer. Modal state, reduced motion, pointer leave, context loss and disposal zero the dynamic response.

The lower-left music widget loads the playback controller on entry for the public demo and keeps one audio owner. It attempts a quiet start, then waits for a trusted play action when autoplay is refused. Drag the surface or use its arrow keys to place it freely. Home resets the corner. Collapsing preserves playback and closing releases the source. The primary entry gate lives before navigation and uses a server session when configured. The Pages mirror remains an ungated synthetic experience.

### Hand-control boundary

On secure public builds the hand button shows a privacy explanation. The small camera adapter ships with the entry. A trusted Enable click requests video only, synchronously, before starting the inference Worker. Pages may warm the four runtime files on intent. Primary skips that fetch because its responses are private and non-cacheable. Pages and the Worker site have separate permissions. The versioned `hand-v1/` files come from the pinned npm package and a checked model. The release inventory verifies all six SHA-256 digests including LICENSE and NOTICE. Change the directory when updating these immutable files. Sample and Personal builds omit them and keep camera access disabled.

The Worker attempts GPU inference, falls back to CPU and filters `fetch` before importing MediaPipe. It permits only same-origin GETs for the model and WASM resources. Frames stay local. The sender keeps one in flight and only the newest pending bitmap. The filter mirrors once, smooths movement and derives a palm openness strength. Open palms drive only the shared particle field. They cannot select photos, open groups, rotate the camera or operate UI controls. Stop, context loss, backgrounding, track loss, teardown or failure end capture. No automatic restart.

Run the standalone inference test with Node 24 and Playwright Chromium or `PLAYWRIGHT_EXECUTABLE_PATH`. This checks first/newest frame selection, cleanup and failure paths. Fake streams and landmark replay cannot establish human accuracy. For live evaluation record only aggregate errors, latency and recovery across lighting, distance, hand dominance and occlusion.

```sh
export HAND_ASSETS="$(mktemp -d)"
npm pack @mediapipe/tasks-vision@1.4.0 --ignore-scripts --pack-destination "$HAND_ASSETS"
curl -fsSL https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task -o "$HAND_ASSETS/hand_landmarker.task"
node --test tests/hand-worker.mjs
```

### Mobile rendering and playback

The renderer caps DPR at 1.6. With a short side of 540 CSS pixels or less it uses at most 1.35, draws 320 snow points and bypasses bloom. The 10,000 tree particles remain. Hidden pages and context loss suspend rendering and collection motion. The index remains usable during loss. Restoring the context resizes the renderer and composer. Reduced motion disables idle animation and damping. Teardown releases listeners, controls, passes, geometries, materials and textures.

Still images remain visible until explicit muted inline playback starts. End, failure, page hiding, navigation and teardown release the source. Ordinary `motion-video` and legacy WebP or MP4 pairs use native playback. A JPEG and MOV `live-photo` loads Apple’s SDK only on explicit play or hold. FULL playback uses `photoTime` in seconds from the manifest or metadata. Missing timing, a failed integrity check or an unsupported codec leaves the still. Both adapters mute video and leave the user's music state alone.

| Platform | Validation boundary |
| --- | --- |
| Linux Chrome | Playwright desktop, simulated touch and synthetic media |
| iOS Safari | Physical device and codecs pending |
| iOS Chrome | Physical device and codecs pending |
| macOS Safari | Native playback pending |
| macOS Chrome | Native playback pending |
| macOS Firefox | Native playback pending |
| Android Chrome | Physical device and codecs pending |

## Build and deployment variants

`npm run dev` selects the synthetic demo by default. Only the development server reads `CTM_CONTENT` from the ignored `.env.local`. It accepts `sample` and `personal`. Preview and release builds ignore this preference. Vite environment injection stays off. No query parameter or client-side switch can select private content.

`pages` emits the public mirror to `dist/`, while `demo` emits a separately inspected freeze to `dist-demo/`. Browser tests serve one artifact at `/` and `/midnight-memories/`. `primary` emits the gated synthetic candidate to `dist-primary/`. `personal` requires `private/config.ts` and `private/manifest.ts` and outputs `dist-personal/`. `sample` uses checked-in synthetic fixtures and `dist-sample/`. Public development blocks private source and personal output. The build rejects private imports outside personal mode. Personal and sample copy only the shared backdrop and icon from public media. They emit generic metadata, noindex and a crawler exclusion. These controls do not authorize requests.

Cloudflare Static Assets serves the primary site. The personal and sample Workers invoke `deploy/missing.js` only on misses, preventing immutable 404 responses under `/versioned/`. There are no deep links. The VPS backup verifies the same personal output by SHA-256 and switches `current` atomically. See [deployment](../deploy/README.md).

`npm run build:demo` reports current raw and gzip sizes. Vite splits Three core and renderer from the application entry. Native dynamic imports fetch optional UI and CSS. The demo omits the gate module. `build:sample` defers the scene until unlock.

Workers uses `public/_headers` for HTML, mutable media and future JSON manifests. The build appends exact paths for the hashed JS, CSS and fonts. A missing file cannot inherit an immutable wildcard. After a deployment, `vite:preloadError` allows one reload per entry URL in a tab. A repeated failure or unavailable session storage leaves the error visible. This guard requires the entry script to have loaded.

## Content contract

`src/content/manifest.ts` defines `Manifest`, `MemoryGroup` and the discriminated `Memory` union. Use unique IDs, existing group IDs, nonempty groups and valid calendar dates. The viewer tries `medium`, then the Live Photo still `photoSrc` when present, then `image`. The full-size button can bypass the preview. Imported files receive content hashes under `/versioned/`. Browser-supported JPEG, PNG, WebP and AVIF can be used directly. Convert HEIC offline.

The checked-in WebPs include a separate 192px thumbnail and 768px illustration for each demo story. The public story set contains no Apple media.

## Personal media tooling

Keep `public/` entirely synthetic. For future personal authoring, copy `private.example` to `private` only if the latter does not exist. Edit the ignored `config.ts` and `manifest.ts`, keeping `privateBuild` true. Configure letter, licensed music and optional gate there. Enforce authorization on both the site and media origin. A client-side PIN, crawler exclusion and hidden URLs offer no access control.

```text
npm run personal:media -- prepare --input /outside/repo [--motion] [--output private/media] [--draft private/manifest.draft.ts]
```

Review draft dates (UTC file modification time), groups, titles, notes and featured flags before merging. ImageMagick strips metadata from WebP derivatives and caps long edges at 320, 960 and 2400 pixels. `--motion` preserves original MOV or MP4 bytes and the matching JPEG for MOV pairs. Verify the actual pairing, rights and metadata before use. Original files can include GPS coordinates. Withhold sensitive originals. Keep private media, URLs and credentials outside Git.

`tools/personal-media.mjs` is a local-only Node CLI. It calls the installed ImageMagick binary, refuses symlinks and unsupported input, writes content-hashed WebP variants, and never overwrites an existing draft. The generated draft stays outside the public module graph until the user edits and places it in the ignored Personal directory.

`npm run personal:check` builds the Personal output first, then checks the private directory marker, symlink boundary, empty local images and unsafe HTTP configuration URLs. The runtime still validates the complete Manifest before mounting the scene. Remote media must use HTTPS and anonymous CORS.

The media tool runs locally. A generated JPEG and MOV can exercise the SDK but cannot validate the metadata of an iPhone export.
