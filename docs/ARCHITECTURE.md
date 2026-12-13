# Christmas Tree Memory architecture

## Ownership

- `src/main.ts` loads local fonts and the selected manifest. Vite resolves `#memories` at build time. A personal build has its own source and output directories. The demo contains no gate or credentials.
- `src/app/App.ts` connects the DOM and native dialogs to navigation. Labels and notes use text nodes. Icon markup uses a fixed set of paths.
- `src/app/Intro.ts` coordinates reveal uniforms, ribbon draw range, star scale and DOM opacity. Skip, early input, reduced motion and disposal share an idempotent finish path. Initialization and thumbnail loading start immediately.
- `src/app/Navigation.ts` is the authoritative state model. It exposes `tree`, `group-opening`, `group-active`, `group-closing`, `memory-detail` and `help` states while `src/scene/gallery/collection.ts` owns one interruptible collection timeline.
- `src/app/SceneManager.ts` owns one renderer, camera, composer, render loop, OrbitControls and pointer raycaster. UI changes cross this boundary through callbacks and `showGroup`, `setMotion` and `setModal`. Scene code uses offscreen 2D textures for the star and markers.
- `src/config/scene.ts` holds the seed, counts, tree dimensions, idle delay and pixel ratio limit. `src/styles/main.css` styles the DOM independently of bloom.

## Visual layers

The lake, sky, forest and mountains are one locally generated scenic backdrop. The interactive foreground is 3D. A seeded generator places 10,000 points on drooping branch clusters with looser tips. Point attributes hold color, size, phase and brightness. The vertex shader animates breathing, twinkle and a spatial pulse. A second cloud handles snow and ambient motes.

The ribbon samples a `CatmullRomCurve3`. Each cross-section has four corners, two broad surfaces and thin edges. The strip rolls about its tangent and tapers at the tail. A view-dependent shader lights the gold, and one `InstancedMesh` carries the flecks. Only the narrow hanging cords use tube geometry. The star has emissive facets and a camera-facing glow. The composer runs `RenderPass`, `UnrealBloomPass` and `OutputPass`.

## Interaction and resource lifetime

Featured cards interpolate along art-directed curve positions. Each has a gold clasp, cord and swinging frame. A raycast on pointer release resolves the marker or frame. Moving more than five CSS pixels cancels a pick even if the pointer returns to its starting position. Orbiting pauses over a target or during manual input. Idle rotation resumes after 3.5 seconds.

Opening a group locks orbit. Cards start at the selected marker's projected location and animate into a camera-relative arc. A page holds up to ten, while the viewer navigates the entire group. Closing the native dialog restores the previous selection. Leaving the group clears the arc, releases non-featured textures and restores manual control.

The requested group drives the toolbar while the mounted marker identifies the cards still on screen. Interrupting a transition kills its timeline at its current progress. The next transition folds from there, swaps cards at zero width and unfolds the latest selection. Reversing to the mounted page reuses its meshes. Modal dialogs pause the collection timeline, retain the underlying phase and restore focus to the opener.

The thumbnail cache is keyed by URL and deduplicates the current request per URL. Featured thumbnails stay resident, while gallery thumbnails are requested per page. Only the viewer requests full images. Square thumbnails fit the print design. Cross-origin assets must allow anonymous CORS requests from the site's origin. A blocked thumbnail falls back to a dark print, and the dialog reports an unavailable image. Obsolete pending image requests are detached and page textures are disposed when the collection closes.

The renderer caps DPR at 1.6, updates projection and postprocessing on resize, and suspends its loop while hidden or context-lost. Three.js handles context restoration, then the application resizes and resumes. Reduced motion starts with idle animation and damping disabled. The scene disposal path releases listeners, controls, passes, geometries, materials, instances and textures.

## Build and deployment variants

The default and `demo` modes build synthetic content to `dist/`. The `pages` mode uses the `/midnight-memories/` base path for GitHub Pages. Only `personal` selects `private/manifest.ts`, uses `dist-personal/` and reads `VITE_` environment variables. Workers serves one entry point with no client-side URLs. Nginx uses release directories and an atomic `current` symlink.

`npm run build:demo` reports raw and gzip sizes. The M2 Vite 8.4.2 build measured the following decimal kB.

| Initial file | Raw | gzip |
| --- | ---: | ---: |
| Application and GSAP | 139.45 | 48.86 |
| Three core | 216.29 | 57.65 |
| Three renderer | 352.38 | 84.30 |
| CSS | 5.78 | 2.28 |

All three JS chunks are critical. Vite groups the two Three modules with Rolldown `codeSplitting`. There are no deferred JS chunks yet. Keep native dynamic imports for optional features as they arrive. The current page and ten retained URLs bound the texture cache, so no additional eviction layer is needed.

Workers uses `public/_headers` for HTML, mutable media and future JSON manifests. The build appends exact paths for the hashed JS, CSS and fonts. A missing file cannot inherit an immutable wildcard. After a deployment, `vite:preloadError` allows one reload per entry URL in a tab. A repeated failure or unavailable session storage leaves the error visible. This guard requires the entry script to have loaded.

## Content contract

`src/content/manifest.ts` defines `Manifest`, `MemoryGroup` and the discriminated `Memory` union. Use unique IDs, existing group IDs, nonempty groups and ISO dates. `live-photo` reserves `photoSrc`, `videoSrc` and optional `photoTime`. The viewer currently displays the still image. The checked-in WebPs were generated offline, including a separate 192px thumbnail and 768px illustration for each story.
