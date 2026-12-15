# Christmas Tree Memory credits and references

The repository has no project-wide license. Third-party terms apply to their own components. The design studies below informed the presentation and interaction design. No code or media from those studies was incorporated into the app.

## What ships

| Component | Use and attribution |
| --- | --- |
| [Three.js r187](https://github.com/mrdoob/three.js/blob/r187/LICENSE) | 3D scene, controls and postprocessing. MIT, © 2010–2026 three.js authors. The build copies the full notice to `three-license.txt`. |
| [GSAP 3.15.1](https://github.com/greensock/GSAP/blob/3.15.1/README.md#license) | Timelines for the camera, photos and invitation. © 2008–2026 GreenSock, [GSAP Standard License](https://gsap.com/community/standard-license/). |
| [Cormorant Garamond](https://github.com/CatharsisFonts/Cormorant) | Title and letter, weights 600 and 500. © 2015 The Cormorant Project Authors. |
| [DM Sans](https://github.com/googlefonts/dm-fonts) | Controls, weight 500. © 2014 The DM Sans Project Authors. |
| [Caveat](https://github.com/googlefonts/caveat) | Handwriting, Google Fonts v23 Latin variable WOFF2. © 2014 The Caveat Project Authors. |
| Demo media | Synthetic illustrations and lake backdrop. The sample landscapes derive from the lake. “Midnight snowfall” is an original 24-second MP3 loop synthesized from layered sine tones, envelopes and stereo echoes. |

All three fonts use SIL Open Font License 1.1. The [build](../vite.config.ts) combines the Cormorant Garamond and DM Sans notices from Fontsource 5.3.1 with the [Caveat notice](../src/features/letter/Caveat-OFL.txt) in `font-licenses.txt`. Chinese text uses system fonts.

## Playback, gestures and rendering

- **Apple LivePhotosKit JS** defines the [player](https://developer.apple.com/documentation/livephotoskitjs/livephotoskit.player) inputs and [photoTime](https://developer.apple.com/documentation/livephotoskitjs/livephotoskit.player/phototime), the still frame’s position in seconds within the video. The [manifest](../src/content/manifest.ts) pairs `photoSrc` and `videoSrc` with that optional timestamp. The [viewer](../src/features/live-photo/LivePhotoPlayer.ts) uses native muted playback on request and keeps the still available on failure. It does not bundle Apple’s SDK.
- **Google MediaPipe** documents synchronous [Hand Landmarker detection for video](https://github.com/google-ai-edge/mediapipe/blob/882724e783b3f00a0616b39bd01dce56c021813d/mediapipe/tasks/web/vision/hand_landmarker/hand_landmarker.ts#L246-L266). The [Worker experiment](../tests/hand-worker.mjs) isolates `detectForVideo` and checks the first and newest synthetic frames. The [source license](https://github.com/google-ai-edge/mediapipe/blob/882724e783b3f00a0616b39bd01dce56c021813d/LICENSE) is Apache 2.0. Review the separately obtained model’s terms before redistributing it. Synthetic frames cannot establish real-hand accuracy.
- **Three.js** documents [Raycaster.setFromCamera](https://threejs.org/docs/pages/Raycaster.html#setFromCamera) and [Texture.dispose](https://threejs.org/docs/pages/Texture.html#dispose). The [scene manager](../src/app/SceneManager.ts) projects the pointer onto a camera-facing plane and releases GPU resources on teardown.

## Design studies

The [Starlit Christmas Tree README](https://github.com/wangxj26/starlit-christmas-tree/blob/6d4a05dc026c096dfd247a1fc470900a48edd188/README.md) describes touch fallback and aspect-aware camera framing. Its [Apache 2.0 license](https://github.com/wangxj26/starlit-christmas-tree/blob/6d4a05dc026c096dfd247a1fc470900a48edd188/LICENSE) and [NOTICE](https://github.com/wangxj26/starlit-christmas-tree/blob/6d4a05dc026c096dfd247a1fc470900a48edd188/NOTICE) identify an upstream Gemini tree. This was a design reference only. No assets, shaders or third-party bundles were copied.

License observations refer to root files at the linked revisions. A missing root license file alone establishes no permission to reuse code, artwork or recordings.

| Projects | Root license at the studied revision |
| --- | --- |
| Canvas UI, React Bits | [Canvas UI terms](https://github.com/DavidHDev/canvas-ui/blob/004b8332a4cc63b49a0d56c62a5f34e1245c75ee/LICENSE.md) and [React Bits terms](https://github.com/DavidHDev/react-bits/blob/c58b18c20c0ef0e22a22b01fec3ae2ff59f5d5e3/LICENSE.md) both add Commons Clause 1.0 to MIT. |
| Timo8848, Wlarskog, zpyztech, mrfeixiang, yuktrium, its-aleezA | MIT |
| timotechnology | GNU GPL v3 |
| KD-Long, moleculemmeng020425, TheWind-upBird, sri-thinesh | No root license file found |

### Presentation and invitation

- [TheWind-upBird/christmas-memory](https://github.com/TheWind-upBird/christmas-memory/blob/6c717c2b01536ea211615f4d3e45a46ff3e28a09/README.md) presents the gift in two languages and credits its inspiration.
- [timotechnology/christmas-tree](https://github.com/timotechnology/christmas-tree/blob/9027e8a6139c1cef53ce9e8a1209019fe165b21f/README.md) separates highlights, controls, setup and fallback.
- [mrfeixiang/christmas-tree-3d](https://github.com/mrfeixiang/christmas-tree-3d/blob/e22c355c880f0c4d032fa7a685e14362cbb085ce/README.md) explains how to operate the experience and music. No tracks were imported.

- [Envelope-reveal, EnvelopeHero.jsx](https://github.com/sri-thinesh/Envelope-reveal/blob/7424097ba2e5e8aa5b1611a05668ddc5492183be/src/components/EnvelopeHero.jsx) coordinates the seal, flap and paper on a GSAP timeline. Our dialog coordinates the paper layers with the existing camera lock.
- [3D-Love-Letter, style.css](https://github.com/yuktrium/3D-Love-Letter/blob/fdec7ef5bf6e339c4f68b52f2c3e93e3af3e04d1/style.css) informed the visual study of floating envelopes and overlapping paper. Our hanging ornament uses Three.js geometry.
- [heart-envelope-animation, js/script.js](https://github.com/its-aleezA/heart-envelope-animation/blob/24acae949b29f935ebebd4a3b5926b43b4e46468/js/script.js) informed the study of editable notes and repeat openings. Our invitation uses a typed record and clears its per-opening listeners.

### Pointer and hand input

- **Timo8848** runs [one-hand detection](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/gestures.js#L32-L84) in the animation loop. Its [gesture rules](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/gestures.js#L140-L157) use [thresholds](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/config.js#L63-L68) for fist, pinch and open hand. Our experiment keeps detection off the rendering thread.
- **Wlarskog/gesture-particles** falls back to [mouse input](https://github.com/Wlarskog/gesture-particles/blob/143b75c7ea86b72204951e0d12ab3497003160c8/src/input/InputManager.ts#L33-L72) when hand data is missing and [samples before updating particles](https://github.com/Wlarskog/gesture-particles/blob/143b75c7ea86b72204951e0d12ab3497003160c8/src/main.ts#L216-L239). This informed the separation of input and rendering so mouse and keyboard remain usable.
- **KD-Long/Particles-Cursor-Animation** projects the [pointer onto a plane](https://github.com/KD-Long/Particles-Cursor-Animation/blob/b786679699b1d2c7a3b4aa362a0895e0d9528e34/src/components/Experience.jsx#L76-L124) and uses a [fading canvas trail](https://github.com/KD-Long/Particles-Cursor-Animation/blob/b786679699b1d2c7a3b4aa362a0895e0d9528e34/src/components/Canvas2D.jsx#L52-L94) for [vertex displacement](https://github.com/KD-Long/Particles-Cursor-Animation/blob/b786679699b1d2c7a3b4aa362a0895e0d9528e34/src/shaders/particles/vertex.glsl#L29-L38). Our tree and ribbon share pointer uniforms.

## Release engineering references

- [Vite build](https://vite.dev/guide/build.html) and [static deployment](https://vite.dev/guide/static-deploy.html) informed Rolldown chunk grouping, preload error handling and the repository base.
- [Cloudflare Static Assets](https://developers.cloudflare.com/workers/static-assets/), [headers](https://developers.cloudflare.com/workers/static-assets/headers/) and [version skew](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/) informed cache rules and checks for missing chunks.
- [Workers Previews](https://developers.cloudflare.com/workers/previews/get-started/), [custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) and [rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) informed the deployment guide.
- [GitHub CLI repository creation](https://cli.github.com/manual/gh_repo_create) covers publishing an existing local checkout.
- [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/) informed separate asset directories and preview settings. The personal Worker handles only unmatched requests.
- [ImageMagick command-line documentation](https://imagemagick.org/script/command-line-processing.php) informs local orientation correction, metadata stripping and bounded WebP variants. ImageMagick is a local preparation tool and is not bundled into the browser build.

## Original scene studies

### Timo8848/gesture-Christmas_tree-3d_with_photo

Commit `d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61`

- [js/photos.js](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/photos.js#L94-L159) groups an aspect-correct image plane with a frame. `updatePhotoLayout` spaces cards vertically, adding a golden-angle offset to a tapered spiral. Keep the grouped cards and angular spacing. Set clearance from the seeded boughs so the ribbon stays visible.
- [js/tree.js](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/tree.js#L59-L100) batches repeated decorations by geometry and material. [js/particle.js](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/particle.js#L125-L150) writes transforms per instance and flags each batch once per frame. Reserve instancing for repeated solid ornaments. Keep foliage in `THREE.Points` to avoid per-needle matrix updates.
- [js/scene.js](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/scene.js#L26-L100) caps pixel ratio and configures damped `OrbitControls` with zoom limits. We use our own bounds, pause automatic rotation during drags and lock the camera during GSAP card transitions.

### moleculemmeng020425/christmas-tree

Commit `78cc4e7181a2ef5f5a9e8d646fd980d87636f74e`

[src/App.tsx](https://github.com/moleculemmeng020425/christmas-tree/blob/78cc4e7181a2ef5f5a9e8d646fd980d87636f74e/src/App.tsx#L383-L420) composes foliage, photo ornaments, decorations, lights and a star in React Three Fiber, then applies thresholded bloom and a vignette. Its [foliage shader](https://github.com/moleculemmeng020425/christmas-tree/blob/78cc4e7181a2ef5f5a9e8d646fd980d87636f74e/src/App.tsx#L58-L123) draws round, depth-scaled points and blends scattered positions toward random cone targets.

Keep the separate visual layers and point-size variation in plain Three.js. Use seeded boughs for a repeatable silhouette. Keep glow concentrated on lights so bright photo details remain legible.

### zpyztech/particle-cinema

Commit `97c13396429483dc966f0c12d17b0374d4f8c71d`

[src/scenes/ChristmasScene.js](https://github.com/zpyztech/particle-cinema/blob/97c13396429483dc966f0c12d17b0374d4f8c71d/src/scenes/ChristmasScene.js#L826-L882) delegates updates and disposal to world, tree, snowfall and deer modules. Its [click effect](https://github.com/zpyztech/particle-cinema/blob/97c13396429483dc966f0c12d17b0374d4f8c71d/src/scenes/ChristmasScene.js#L298-L360) reuses slots in a sparkle buffer and spawns bursts at a fixed distance along the pointer ray.

The demo uses one render loop. Selection reuses the existing point attributes and centers a GPU pulse at the marker's world position.

### DavidHDev/canvas-ui

Commit `004b8332a4cc63b49a0d56c62a5f34e1245c75ee`

[src/lib/ParticleReveal/ParticleRevealVanilla.ts](https://github.com/DavidHDev/canvas-ui/blob/004b8332a4cc63b49a0d56c62a5f34e1245c75ee/src/lib/ParticleReveal/ParticleRevealVanilla.ts#L121-L139) feathers a circular reveal around the pointer. Its [animation loop](https://github.com/DavidHDev/canvas-ui/blob/004b8332a4cc63b49a0d56c62a5f34e1245c75ee/src/lib/ParticleReveal/ParticleRevealVanilla.ts#L404-L432) bypasses smoothing for reduced motion.

We use immediate reveals under reduced motion, animate hover on the existing meshes, and keep the full photo and controls in the DOM dialog.

### DavidHDev/react-bits

Commit `c58b18c20c0ef0e22a22b01fec3ae2ff59f5d5e3`

- [src/ts-default/Animations/Ribbons/Ribbons.tsx](https://github.com/DavidHDev/react-bits/blob/c58b18c20c0ef0e22a22b01fec3ae2ff59f5d5e3/src/ts-default/Animations/Ribbons/Ribbons.tsx#L421-L448) varies strip width along a pointer trail. Apply the width profile to our custom flat ribbon along its tree spiral. Skip the cursor tracking and separate WebGL renderer.
- [src/ts-default/Components/SpotlightCard/SpotlightCard.tsx](https://github.com/DavidHDev/react-bits/blob/c58b18c20c0ef0e22a22b01fec3ae2ff59f5d5e3/src/ts-default/Components/SpotlightCard/SpotlightCard.tsx#L144-L197) centers a radial highlight on a focused child or follows the pointer. Give dialog controls equivalent keyboard and pointer feedback while preserving a visible focus outline.
