# Christmas Tree Memory architecture

## Ownership

- `src/main.ts` loads local fonts, installs guarded preload recovery and boots `#entry`. Vite selects `#memories` and `#experience` at build time. `launch` validates content, starts the scene and attaches cleanup to the entry's abort signal.
- `src/app/App.ts` connects the DOM and native dialogs to navigation. Labels and notes use text nodes. Icon markup uses a fixed set of paths.
- `src/app/Intro.ts` coordinates reveal uniforms, ribbon draw range, star scale and DOM opacity. Skip, early input, reduced motion and disposal share an idempotent finish path. Initialization and thumbnail loading start immediately.
- `src/app/Navigation.ts` is the authoritative state model. It exposes `tree`, `group-opening`, `group-active`, `group-closing`, `memory-detail`, `letter` and `help` states while `src/scene/gallery/collection.ts` owns one interruptible collection timeline.
- `src/app/SceneManager.ts` owns one renderer, camera, composer, render loop, OrbitControls and pointer raycaster. UI changes cross this boundary through callbacks and `showGroup`, `setMotion` and `setModal`. Scene code uses offscreen 2D textures for the star and markers.
- `src/config/scene.ts` holds the seed, counts, tree dimensions, idle delay and pixel ratio limit. `src/styles/main.css` styles the DOM independently of bloom.

## Visual layers

The lake, sky, forest and mountains are one locally generated scenic backdrop. The interactive foreground is 3D. A seeded generator places 10,000 points on drooping branch clusters with looser tips. Point attributes hold color, size, phase and brightness. The vertex shader animates breathing, twinkle and a spatial pulse. A second cloud handles snow and ambient motes.

The ribbon samples a `CatmullRomCurve3`. Each cross-section has four corners, two broad surfaces and thin edges. The strip rolls about its tangent and tapers at the tail. A view-dependent shader lights the gold, and one `InstancedMesh` carries the flecks. Only the narrow hanging cords use tube geometry. The star has emissive facets and a camera-facing glow. The composer runs `RenderPass`, `UnrealBloomPass` and `OutputPass`.

## Interaction and resource lifetime

Featured cards interpolate along art-directed curve positions. Each has a gold clasp, cord and swinging frame. A raycast on pointer release resolves the marker or frame. Moving more than five CSS pixels cancels a pick even if the pointer returns to its starting position. Orbiting pauses over a target or during manual input. Idle rotation resumes after 3.5 seconds.

Opening a group locks orbit. Cards start at the selected marker's projected location and animate into a camera-relative arc. A page holds up to ten, while the viewer navigates the entire group. Closing the native dialog restores the previous selection. Leaving the group clears the arc, releases non-featured textures and restores manual control.

The requested group drives the toolbar while the mounted marker identifies the cards still on screen. Interrupting a transition kills its timeline at its current progress. The next transition folds from there, swaps cards at zero width and unfolds the latest selection. Reversing to the mounted page reuses its meshes. Modal dialogs pause the collection timeline, retain the underlying phase and restore focus to the opener.

The thumbnail cache shares one material and one pending request per URL. Featured thumbnails stay resident. The current page adds at most ten others. On decode, pending prints fit the image proportionally. On failure the dark print remains and a later request may retry. Discarded prints are detached, obsolete image requests lose their handlers and source, and page textures are disposed. This bounds residency without an LRU. Remote images must allow anonymous CORS.

The envelope shares the ribbon, raycaster and modal lock. Entering `letter` reserves the dialog even while its code loads. The GSAP context animates camera position, target, flap, paper and text. Closing cancels the reveal and returns from the current progress. A per-opening abort signal clears listeners, restores the saved camera and lets focus return. When opened from a collection, the arc stays paused and the camera stays in place.

Music has an independent lifecycle. The first click imports its widget. The singleton audio element has no source until Play. The playback controller ignores stale rejections and releases the source on teardown. The optional gate lives before navigation. A single successful six-digit entry unmounts it and starts concurrent imports of the personal manifest and scene. Reload clears the unlock. There is no session credential.

The renderer caps DPR at 1.6, updates projection and postprocessing on resize, and suspends its loop while hidden or context-lost. Three.js handles context restoration, then the application resizes and resumes. Reduced motion starts with idle animation and damping disabled. The scene disposal path releases listeners, controls, passes, geometries, materials, instances and textures.

## Build and deployment variants

Default and `demo` build the public tree to `dist/`. `pages` builds the same content at `/midnight-memories/`. `personal` requires `private/config.ts` and `private/manifest.ts` and outputs `dist-personal/`. `sample` uses checked-in synthetic fixtures and `dist-sample/`. Environment injection is disabled. Public development blocks private source and personal output. The build rejects private imports outside personal mode. Personal and sample copy only the shared backdrop and icon from public media. They emit generic metadata, noindex and a crawler exclusion. These controls do not authorize requests.

Cloudflare Static Assets serves the primary site. The personal and sample Workers invoke `deploy/missing.js` only on misses, preventing immutable 404 responses under `/versioned/`. There are no deep links. The VPS backup verifies the same personal output by SHA-256 and switches `current` atomically. See [deployment](../deploy/README.md).

`npm run build:demo` reports raw and gzip sizes. M3 with Vite 8.4.2 measured the following decimal kB for the root build.

| File | Raw | gzip |
| --- | ---: | ---: |
| Application and GSAP | 148.43 | 52.20 |
| Three core | 216.29 | 57.65 |
| Three renderer | 352.38 | 84.30 |
| CSS | 6.34 | 2.43 |
| Deferred letter JS | 3.04 | 1.27 |
| Deferred music JS | 4.71 | 1.86 |
| Deferred Live Photo JS | 0.60 | 0.35 |

The demo keeps all three core JS chunks critical. Vite groups the two Three modules with Rolldown `codeSplitting`. Native dynamic imports fetch optional UI and associated CSS. In a local gated build the entry and gate JS measured 4.33 and 2.93 kB raw, 2.02 and 1.37 kB gzip. The manifest and scene load after unlock. Asset and manifest sizes vary by content.

Workers uses `public/_headers` for HTML, mutable media and future JSON manifests. The build appends exact paths for the hashed JS, CSS and fonts. A missing file cannot inherit an immutable wildcard. After a deployment, `vite:preloadError` allows one reload per entry URL in a tab. A repeated failure or unavailable session storage leaves the error visible. This guard requires the entry script to have loaded.

## Content contract

`src/content/manifest.ts` defines `Manifest`, `MemoryGroup` and the discriminated `Memory` union. Use unique IDs, existing group IDs, nonempty groups and valid calendar dates. The viewer tries `medium`, then the Live Photo still `photoSrc` when present, then `image`. The full-size button can bypass the preview. Imported files receive content hashes under `/versioned/`. Browser-supported JPEG, PNG, WebP and AVIF can be used directly. Convert HEIC offline.

For `live-photo`, `videoSrc` is assigned only on explicit play. Changing or closing a memory cancels the previous viewer session and releases video resources. A blocked video leaves the still usable. `photoTime` is validated for future Apple playback. The checked-in WebPs include a separate 192px thumbnail and 768px illustration for each demo story.
