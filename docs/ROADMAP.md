# Roadmap

## M1 — Interactive tree · complete

The local milestone covers the particle tree, star, ribbon, ornaments, grouped browsing, DOM reader, synthetic content and separate build selection. Keep desktop interaction and visual checks in the release workflow.

## M1.5 — Polish · complete

- Add the cinematic entrance and reduced-motion path. Normal motion blocks input until the reveal completes. Reduced motion enters immediately.
- Keep collection controls as memory categories with toggle, direct switching, Back to tree and Escape behavior.
- Keep one WebGL renderer and one interruptible GSAP collection timeline.
- Verify Pages subpath assets, browser interaction coverage and media loading behavior.

## M2 — Release engineering · complete

- Publish the synthetic demo through GitHub Pages and a Cloudflare Workers Static Assets preview.
- Keep HTML revalidation, immutable fingerprinted assets and short-lived mutable media caching.
- Prepare the isolated VPS release layout without changing an existing site.

## M2.1 — Audit and hardening · complete

- High when a development server is exposed. Private raw imports and file requests were reachable locally. Deny private source and personal output before Vite initializes its file filters. Regression tests use temporary synthetic files.
- Medium. Personal output previously inherited public media. Isolate its assets and configuration, exclude environment injection and use a separate synthetic preview.
- Medium. A wildcard cached missing versioned media immutably during preview testing. Return uncached 404s for misses. Keep the guarded single reload for stale dynamic chunks.
- Low. Fit portrait and landscape thumbnails without stretching. Keep the bounded featured and page cache.
- Informational. History and artifact scans are release checks. Client-side settings and direct media URLs are inspectable.

## M3 — Personal experience · complete

- Animated invitation, manual music player, optional six-digit gate, typed configuration, independent build outputs and image variants.
- Native motion playback with still fallback and on-demand video loading.
- Synthetic Cloudflare preview, personal deployment checks and isolated Nginx staging, activation and rollback procedures.

## M3.1 — Immersive experience and art direction · complete

- Make the ribbon the primary navigation. Keep every marker selectable while viewing a collection. Offer the compact Memories index for keyboard and fallback access.
- Protect the timed entrance from accidental input. Honor reduced motion immediately. Keep letter skip and close separate.
- Refine branch depth, satin highlights, hanging envelope, unfolding stationery, local typography and compact music controls.
- Share runtime startup and a single development command. Verify the same synthetic artifact at both hosting paths and isolate gated builds.
- Refresh both READMEs, screenshots, motion preview and pinned study notes.

## M3.2 — Personal content workflow · complete

- M3.2.1 adds local media preparation, content-hashed image variants, Manifest drafts and media validation.
- M3.2.2 keeps authoring file-based through the ignored Manifest and experience configuration, with a local check command.
- M3.2.3 prepares separate Cloudflare Personal and VPS backup releases with mapping checks, cache validation and rollback.
- Real photos, real notes, invitation text and authorized music remain operator-supplied inputs.
- Keep real content out of the public Demo, GitHub Pages artifact and synthetic previews.

## M3.3 — Interaction and art direction · complete

- Completed the tree-to-viewer focus transition with projected card geometry, staged image entry, delayed notes and current-card restoration.
- Completed restrained pointer-field, particle-wake, ribbon highlight and ornament-hover feedback through the existing renderer and shader path.
- Refined photo-to-ribbon attachment with explicit cords, clasps, depth separation and reduced-motion handling without adding a second renderer.
- Kept the compact Memories index and non-interruptible entrance. Browser coverage validates reduced motion, keyboard parity and WebGL fallback.

## M3.4 — Real personal content · awaiting inputs

Import the chosen photographs, edit notes and invitation details, and review music rights and motion metadata. Check the actual media origins, CORS, TLS and both hostnames before publishing the frozen Personal artifact.

## M4 — Mobile and Live Photo compatibility

Test real touch devices, small screens, Safari, high-DPI GPUs and supported MOV codecs. Evaluate Apple LivePhotosKit JS and still-frame synchronization. Keep the static fallback.

## M5 — Optional advanced interaction · research

The isolated Worker test exercises MediaPipe with synthetic frames. Before exposing controls, validate real gestures, permission denial, track cleanup, modal suspension, model licensing and keyboard/mouse parity. Camera access remains disabled.
