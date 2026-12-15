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

The ribbon samples a `CatmullRomCurve3`. Each cross-section has four corners, two broad surfaces and thin edges. The strip rolls about its tangent and tapers at the tail. A view-dependent shader moves a narrow satin highlight between gold edges. One `InstancedMesh` carries the flecks. Only the narrow hanging cords use tube geometry. The star has emissive facets and a camera-facing glow. Branch lighting varies with depth, and the snow shader softens near-camera flakes. The composer runs `RenderPass`, `UnrealBloomPass` and `OutputPass`.

## Interaction and resource lifetime

Featured cards interpolate along art-directed curve positions. Each has a gold clasp, cord and swinging frame. A raycast on pointer release resolves the marker or frame. Moving more than five CSS pixels cancels a pick even if the pointer returns to its starting position. Orbiting pauses over a target or during manual input. Idle rotation resumes after 3.5 seconds.

Opening a group locks orbit and interpolates from the saved camera position to a wider view along the same direction. Cards start at the marker's current projection and unfold below the tree. Markers stay pickable during motion. Only settled cards accept clicks. A page holds up to ten, while the viewer navigates the entire group. Leaving the group clears the arc, releases non-featured textures and restores the saved view.

The native **Memories** popover holds the manifest-driven index and optional invitation. Escape dismisses the popover before the underlying collection. Index actions return focus to the persistent trigger. With WebGL unavailable the same index opens the DOM reader directly.

The requested group drives the toolbar while the mounted marker identifies the cards still on screen. Interrupting a transition kills its timeline at its current progress. The next transition folds from there, swaps cards at zero width and unfolds the latest selection. Reversing to the mounted page reuses its meshes. Modal dialogs pause the collection timeline, retain the underlying phase and restore focus to the opener.

The thumbnail cache shares one material and one pending request per URL. Featured thumbnails stay resident. The current page adds at most ten others. On decode, pending prints fit the image proportionally. On failure the dark print remains and a later request may retry. Discarded prints are detached, obsolete image requests lose their handlers and source, and page textures are disposed. This bounds residency without an LRU. Remote images must allow anonymous CORS.

The cream envelope hangs from the ribbon by a curved thread and clasp. It shares the raycaster and modal lock. Entering `letter` reserves the dialog even while its code loads. One GSAP context animates camera position, target, seal, flap, paper and text. Temporary folded panels disappear before reading. CSS grain, inline winter artwork and two deferred font faces finish the sheet. Closing cancels the reveal and returns from the current progress. An abort signal clears listeners, restores the saved camera and lets focus return. When opened from a collection, the arc stays paused and the camera stays in place.

### Photo focus lifecycle

`SceneManager.focusPhoto(memory)` finds a featured ornament or mounted collection card. It hides that mesh and projects four corners through the active camera in CSS pixels. `App` moves the entire paper print from that center, scale and angle while the camera zooms slightly. The cached thumbnail remains visible until the larger image loads. Closing measures the return position again at the original zoom. The scene retains ownership of the mesh layout, including changes made during resize.

Switching stories releases the old card and cancels pending media work. When the new story has no visible card on the current page, the viewer fades back to the original page. Closing ignores further navigation until focus and camera state are restored.

The viewer stays a native dialog. It does not create another Three.js object, renderer or gallery dependency. `prefers-reduced-motion` enters the final layout immediately and still releases the focus state. Failed image variants keep the DOM controls available.

### Pointer field

`SceneManager` converts pointer coordinates into a camera-facing world plane. It smooths the position and velocity once per render frame, then writes shared uniforms to the tree particle shader and ribbon shader. The particle vertex shader calculates local influence and a short wake. Ornament hover uses the existing meshes and collection cards. No JavaScript loop mutates the particle buffer. Modal state, reduced motion, pointer leave, context loss and disposal zero the dynamic response.

Music has an independent lifecycle. The first click imports its widget. The singleton audio element has no source until Play. The playback controller ignores stale rejections and releases the source on teardown. The optional gate lives before navigation. A single successful six-digit entry unmounts it and starts concurrent imports of the personal manifest and scene. Reload clears the unlock. There is no session credential.

### Hand-control boundary

`src/features/hand-control/` defines an opt-in Worker contract. An abort signal isolates each session, detaches callbacks and terminates the worker. The app imports neither the adapter nor a model and requests no camera access.

The optional `tests/hand-worker.mjs` starts a loopback server and runs MediaPipe `detectForVideo()` in a Chrome module Worker. The test harness sends six blank frames, processes the first and newest, and checks for zero hands and clean shutdown. This verifies inference and backpressure on synthetic input. It cannot establish gesture accuracy, camera cleanup or performance on real devices.

Run the experiment separately with Node 24 and Playwright Chromium or `PLAYWRIGHT_EXECUTABLE_PATH`. The test verifies both downloaded files by SHA-256. Keep the assets outside the repository.

```sh
export HAND_ASSETS="$(mktemp -d)"
npm pack @mediapipe/tasks-vision@1.4.0 --ignore-scripts --pack-destination "$HAND_ASSETS"
curl -fsSL https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task -o "$HAND_ASSETS/hand_landmarker.task"
node --test tests/hand-worker.mjs
```

The renderer caps DPR at 1.6, updates projection and postprocessing on resize, and suspends its loop while hidden or context-lost. Three.js handles context restoration, then the application resizes and resumes. Reduced motion starts with idle animation and damping disabled. The scene disposal path releases listeners, controls, passes, geometries, materials, instances and textures.

## Build and deployment variants

`npm run dev` selects the synthetic demo by default. Only the development server reads `CTM_CONTENT` from the ignored `.env.local`. It accepts `sample` and `personal`. Preview and release builds ignore this preference. Vite environment injection stays off. No query parameter or client-side switch can select private content.

Default, `demo` and `pages` emit the same relative public tree to `dist/`. Browser tests serve one artifact at `/` and `/midnight-memories/`. `personal` requires `private/config.ts` and `private/manifest.ts` and outputs `dist-personal/`. `sample` uses checked-in synthetic fixtures and `dist-sample/`. Both use root paths for deployment checks. Public development blocks private source and personal output. The build rejects private imports outside personal mode. Personal and sample copy only the shared backdrop and icon from public media. They emit generic metadata, noindex and a crawler exclusion. These controls do not authorize requests.

Cloudflare Static Assets serves the primary site. The personal and sample Workers invoke `deploy/missing.js` only on misses, preventing immutable 404 responses under `/versioned/`. There are no deep links. The VPS backup verifies the same personal output by SHA-256 and switches `current` atomically. See [deployment](../deploy/README.md).

`npm run build` reports raw and gzip sizes. M3.3 with Vite 8.4.2 measured the following decimal kB for the public build.

| File | Raw | gzip |
| --- | ---: | ---: |
| Application and GSAP | 156.81 | 55.25 |
| Three core | 232.11 | 62.62 |
| Three renderer | 352.37 | 84.30 |
| CSS | 7.15 | 2.62 |
| Deferred letter JS | 4.73 | 1.90 |
| Deferred letter CSS | 6.21 | 2.46 |
| Deferred music JS | 4.76 | 1.89 |
| Deferred music CSS | 2.66 | 1.11 |
| Deferred Motion Photo JS | 0.60 | 0.35 |

The demo keeps all three core JS chunks critical and omits the gate module. Vite groups the two Three modules with Rolldown `codeSplitting`. Native dynamic imports fetch optional UI and associated CSS. In `build:sample` the entry and gate JS measured 6.35 and 2.94 kB raw, 2.75 and 1.38 kB gzip. The manifest and scene load after unlock. Asset and manifest sizes vary by content.

Workers uses `public/_headers` for HTML, mutable media and future JSON manifests. The build appends exact paths for the hashed JS, CSS and fonts. A missing file cannot inherit an immutable wildcard. After a deployment, `vite:preloadError` allows one reload per entry URL in a tab. A repeated failure or unavailable session storage leaves the error visible. This guard requires the entry script to have loaded.

## Content contract

`src/content/manifest.ts` defines `Manifest`, `MemoryGroup` and the discriminated `Memory` union. Use unique IDs, existing group IDs, nonempty groups and valid calendar dates. The viewer tries `medium`, then the Live Photo still `photoSrc` when present, then `image`. The full-size button can bypass the preview. Imported files receive content hashes under `/versioned/`. Browser-supported JPEG, PNG, WebP and AVIF can be used directly. Convert HEIC offline.

For `live-photo`, `videoSrc` is assigned only on explicit play. Changing or closing a memory cancels the previous viewer session and releases video resources. A blocked video leaves the still usable. `photoTime` is validated for future Apple playback. The checked-in WebPs include a separate 192px thumbnail and 768px illustration for each demo story.

## Personal media tooling

`tools/personal-media.mjs` is a local-only Node CLI. It calls the installed ImageMagick binary, refuses symlinks and unsupported input, writes content-hashed WebP variants, and never overwrites an existing draft. The generated draft stays outside the public module graph until the user edits and places it in the ignored Personal directory.

`npm run personal:check` builds the Personal output first, then checks the private directory marker, symlink boundary, empty local images and unsafe HTTP configuration URLs. The runtime still validates the complete Manifest before mounting the scene. Remote media must use HTTPS and anonymous CORS.

The media tool does not upload files, alter originals or create a server-side content store. Motion video remains an explicit viewer request. Apple-specific Live Photo synchronization remains a future compatibility task.
