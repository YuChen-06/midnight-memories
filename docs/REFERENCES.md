# Christmas Tree Memory references

The five original scene studies and subsequent M3.1 references are pinned below. No project was vendored. Performance claims from upstream projects have not been independently benchmarked.

## M3.1 inspiration and attribution

**Inspired by** describes presentation ideas taken from the following READMEs.

- [TheWind-upBird/christmas-memory](https://github.com/TheWind-upBird/christmas-memory/blob/6c717c2b01536ea211615f4d3e45a46ff3e28a09/README.md) presents the gift in two languages and credits its inspiration.
- [timotechnology/christmas-tree](https://github.com/timotechnology/christmas-tree/blob/9027e8a6139c1cef53ce9e8a1209019fe165b21f/README.md) separates highlights, controls, setup and fallback.
- [mrfeixiang/christmas-tree-3d](https://github.com/mrfeixiang/christmas-tree-3d/blob/e22c355c880f0c4d032fa7a685e14362cbb085ce/README.md) explains how to operate the experience and music. No tracks were imported.

**Studied implementation** describes specific source files reviewed for timing and composition.

- [Envelope-reveal, EnvelopeHero.jsx](https://github.com/sri-thinesh/Envelope-reveal/blob/7424097ba2e5e8aa5b1611a05668ddc5492183be/src/components/EnvelopeHero.jsx) coordinates the seal, flap and paper on a GSAP timeline. Our dialog coordinates the paper layers with the existing camera lock.
- [3D-Love-Letter, style.css](https://github.com/yuktrium/3D-Love-Letter/blob/fdec7ef5bf6e339c4f68b52f2c3e93e3af3e04d1/style.css) informed the visual study of floating envelopes and overlapping paper. Our hanging ornament uses Three.js geometry.
- [heart-envelope-animation, js/script.js](https://github.com/its-aleezA/heart-envelope-animation/blob/24acae949b29f935ebebd4a3b5926b43b4e46468/js/script.js) informed the study of editable notes and repeat openings. Our invitation uses a typed record and clears its per-opening listeners.

**Adapted code** applies to source reused with modifications. No code from these six M3.1 references was incorporated.

## M3.3 interaction studies

These references informed bounded interaction experiments. None is a runtime dependency and no source was copied.

**Inspired by**

- [Canvas UI](https://github.com/DavidHDev/canvas-ui) informed the pointer influence radius, falloff and reduced-motion bypass used by the existing tree shader.
- [Timo8848/gesture-Christmas_tree-3d_with_photo](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/tree/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61) informed the optional gesture direction and the rule that camera denial must leave mouse and keyboard usable. Its pinned [`js/gestures.js`](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/gestures.js#L32-L84) initializes one VIDEO hand, runs detection from `requestAnimationFrame`, and falls back after camera or model setup failure. Its pinned [`js/gestures.js`](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/gestures.js#L140-L157) and [`js/config.js`](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/config.js#L63-L68) classify fist, pinch and open-hand states with explicit ratios.

**Studied implementation**

- [Wlarskog/gesture-particles](https://github.com/Wlarskog/gesture-particles/tree/143b75c7ea86b72204951e0d12ab3497003160c8) informed the separation between input sampling, gesture state and GPU rendering. Its pinned [`src/input/InputManager.ts`](https://github.com/Wlarskog/gesture-particles/blob/143b75c7ea86b72204951e0d12ab3497003160c8/src/input/InputManager.ts#L33-L72) polls hand input first and returns mouse input when no hand frame is available. Its pinned [`src/main.ts`](https://github.com/Wlarskog/gesture-particles/blob/143b75c7ea86b72204951e0d12ab3497003160c8/src/main.ts#L216-L239) passes the sampled frame into the state machine before the particle update. The current project stops at a disabled lifecycle POC.
- [KD-Long/Particles-Cursor-Animation](https://github.com/KD-Long/Particles-Cursor-Animation/tree/b786679699b1d2c7a3b4aa362a0895e0d9528e34) supplied a pointer-feedback sample. Its pinned [`src/components/Experience.jsx`](https://github.com/KD-Long/Particles-Cursor-Animation/blob/b786679699b1d2c7a3b4aa362a0895e0d9528e34/src/components/Experience.jsx#L76-L124) maps `pointermove` to normalized coordinates, raycasts an invisible plane and forwards UV coordinates. Its pinned [`src/components/Canvas2D.jsx`](https://github.com/KD-Long/Particles-Cursor-Animation/blob/b786679699b1d2c7a3b4aa362a0895e0d9528e34/src/components/Canvas2D.jsx#L52-L94) leaves a fading glow trail, which the pinned [vertex shader](https://github.com/KD-Long/Particles-Cursor-Animation/blob/b786679699b1d2c7a3b4aa362a0895e0d9528e34/src/shaders/particles/vertex.glsl#L29-L38) uses for displacement. No code was copied.
- [Google's Hand Landmarker web guide](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js) documents the web task API. The official pinned [`HandLandmarker.detectForVideo`](https://github.com/google-ai-edge/mediapipe/blob/882724e783b3f00a0616b39bd01dce56c021813d/mediapipe/tasks/web/vision/hand_landmarker/hand_landmarker.ts#L246-L266) implementation waits synchronously for the video result. A future camera path therefore needs worker isolation or another explicit scheduling boundary.

**Adapted code**

- None. M3.3 keeps the existing Vanilla TypeScript, Three.js and GSAP architecture.

### Typography

The local [Cormorant Garamond](https://github.com/CatharsisFonts/Cormorant) and [DM Sans](https://github.com/googlefonts/dm-fonts) Latin faces come from the pinned Fontsource 5.3.1 packages. The title uses Cormorant 600, the letter body uses 500 and controls use DM Sans 500. [Caveat](https://github.com/googlefonts/caveat) is the Google Fonts v23 Latin variable WOFF2 used for handwriting. Its [OFL notice](../src/features/letter/Caveat-OFL.txt) ships alongside both Fontsource notices in `font-licenses.txt` in every build. All three use SIL Open Font License 1.1. Chinese text falls back to available system fonts.

## Original scene studies

## Release engineering references

- [Vite build](https://vite.dev/guide/build.html) and [static deployment](https://vite.dev/guide/static-deploy.html) informed Rolldown chunk grouping, preload error handling and the repository base.
- [Three.js Texture](https://threejs.org/docs/pages/Texture.html) informed upload and disposal of decoded thumbnails.
- [Cloudflare Static Assets](https://developers.cloudflare.com/workers/static-assets/), [headers](https://developers.cloudflare.com/workers/static-assets/headers/) and [version skew](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/) informed cache rules and checks for missing chunks.
- [Workers Previews](https://developers.cloudflare.com/workers/previews/get-started/), [custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) and [rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) informed the deployment guide.
- [GitHub CLI repository creation](https://cli.github.com/manual/gh_repo_create) covers publishing an existing local checkout.
- [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/) informed separate asset directories and preview settings. The personal Worker handles only unmatched requests.
- [Apple LivePhotosKit JS](https://developer.apple.com/documentation/livephotoskitjs) informed the still, motion and timestamp contract. This release uses a native muted video element and does not include the Apple SDK.
- [ImageMagick command-line documentation](https://imagemagick.org/script/command-line-processing.php) informs local orientation correction, metadata stripping and bounded WebP variants. ImageMagick is a local preparation tool and is not bundled into the browser build.

The sample landscape variants come from the synthetic lake background. The demo music is an original 24-second loop synthesized with layered sine tones, envelopes and stereo echoes, encoded locally as MP3. No sampled recording or external audio service is required.

## Timo8848/gesture-Christmas_tree-3d_with_photo

Commit `d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61`

- [js/photos.js](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/photos.js#L94-L159) groups an aspect-correct image plane with a frame. `updatePhotoLayout` spaces cards vertically, adding a golden-angle offset to a tapered spiral. Keep the grouped cards and angular spacing. Set clearance from the seeded boughs so the ribbon stays visible.
- [js/tree.js](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/tree.js#L59-L100) batches repeated decorations by geometry and material. [js/particle.js](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/particle.js#L125-L150) writes transforms per instance and flags each batch once per frame. Reserve instancing for repeated solid ornaments. Keep foliage in `THREE.Points` to avoid per-needle matrix updates.
- [js/scene.js](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo/blob/d5e6ebfe8409161fa7d8ba7cbac501151a5f5b61/js/scene.js#L26-L100) caps pixel ratio and configures damped `OrbitControls` with zoom limits. We use our own bounds, pause automatic rotation during drags and lock the camera during GSAP card transitions.

## moleculemmeng020425/christmas-tree

Commit `78cc4e7181a2ef5f5a9e8d646fd980d87636f74e`

[src/App.tsx](https://github.com/moleculemmeng020425/christmas-tree/blob/78cc4e7181a2ef5f5a9e8d646fd980d87636f74e/src/App.tsx#L383-L420) composes foliage, photo ornaments, decorations, lights and a star in React Three Fiber, then applies thresholded bloom and a vignette. Its [foliage shader](https://github.com/moleculemmeng020425/christmas-tree/blob/78cc4e7181a2ef5f5a9e8d646fd980d87636f74e/src/App.tsx#L58-L123) draws round, depth-scaled points and blends scattered positions toward random cone targets.

Keep the separate visual layers and point-size variation in plain Three.js. Use seeded boughs for a repeatable silhouette. Keep glow concentrated on lights so bright photo details remain legible.

## zpyztech/particle-cinema

Commit `97c13396429483dc966f0c12d17b0374d4f8c71d`

[src/scenes/ChristmasScene.js](https://github.com/zpyztech/particle-cinema/blob/97c13396429483dc966f0c12d17b0374d4f8c71d/src/scenes/ChristmasScene.js#L826-L882) delegates updates and disposal to world, tree, snowfall and deer modules. Its [click effect](https://github.com/zpyztech/particle-cinema/blob/97c13396429483dc966f0c12d17b0374d4f8c71d/src/scenes/ChristmasScene.js#L298-L360) reuses slots in a sparkle buffer and spawns bursts at a fixed distance along the pointer ray.

The demo uses one render loop. Selection reuses the existing point attributes and centers a GPU pulse at the marker's world position.

## DavidHDev/canvas-ui

Commit `004b8332a4cc63b49a0d56c62a5f34e1245c75ee`

[src/lib/ParticleReveal/ParticleRevealVanilla.ts](https://github.com/DavidHDev/canvas-ui/blob/004b8332a4cc63b49a0d56c62a5f34e1245c75ee/src/lib/ParticleReveal/ParticleRevealVanilla.ts#L121-L139) feathers a circular reveal around the pointer. Its [animation loop](https://github.com/DavidHDev/canvas-ui/blob/004b8332a4cc63b49a0d56c62a5f34e1245c75ee/src/lib/ParticleReveal/ParticleRevealVanilla.ts#L404-L432) bypasses smoothing for reduced motion.

We use immediate reveals under reduced motion, animate hover on the existing meshes, and keep the full photo and controls in the DOM dialog.

## DavidHDev/react-bits

Commit `c58b18c20c0ef0e22a22b01fec3ae2ff59f5d5e3`

- [src/ts-default/Animations/Ribbons/Ribbons.tsx](https://github.com/DavidHDev/react-bits/blob/c58b18c20c0ef0e22a22b01fec3ae2ff59f5d5e3/src/ts-default/Animations/Ribbons/Ribbons.tsx#L421-L448) varies strip width along a pointer trail. Apply the width profile to our custom flat ribbon along its tree spiral. Skip the cursor tracking and separate WebGL renderer.
- [src/ts-default/Components/SpotlightCard/SpotlightCard.tsx](https://github.com/DavidHDev/react-bits/blob/c58b18c20c0ef0e22a22b01fec3ae2ff59f5d5e3/src/ts-default/Components/SpotlightCard/SpotlightCard.tsx#L144-L197) centers a radial highlight on a focused child or follows the pointer. Give dialog controls equivalent keyboard and pointer feedback while preserving a visible focus outline.
