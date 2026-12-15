# Christmas Tree Memory — A Little Christmas World

## Experience

The visitor arrives through a restrained cinematic reveal at a night lake. A star and a gold ribbon trace a luminous tree of individual lights. A slow orbit reveals small prints hung from the spiral. The scene stays mounted as the visitor moves between a collection, a single story and the tree.

The public demo uses five collections, 50 synthetic memories and ten featured ornaments. Content edits determine membership and featured status. A group may contain more than ten memories.

## Desktop acceptance

1. Open the public page with WebGL 2 enabled. Over roughly 5.5 seconds, the sky lights up, particles gather, the star ignites, the ribbon draws and prints settle. The title and subtitle appear last. The scene ignores clicks, drags, wheel input and keys during the entrance. Reduced motion skips the wait, including when enabled mid-reveal. No music, PIN or camera permission interrupts the visit.
2. Orbit through a full turn, drag vertically and zoom to both limits. Dragging across a photo must not open it. Automatic motion resumes after idle unless paused, reduced or still hovering over a target.
3. Select a photo. Its illustration, date, title and note appear. Previous and next wrap within the featured photos. Close returns to the same camera view.
4. Hover a gold symbol to learn its name. Select it to light the marker, pulse nearby particles and unfold a curved row below the tree. All five symbols remain available while browsing. Use **Memories** to reach the same collections and invitation by keyboard.
5. Use keyboard focus, Enter, arrow keys and Escape. With reduced motion enabled the initial scene stays still and reveals are immediate.
6. Resize the viewport and switch tabs. A lost context displays a restoration message. Without WebGL 2 the index opens the same DOM reader immediately.

## Collection transitions

- Selecting the current ribbon marker or active index item again returns to the tree.
- Selecting another collection during an active transition continues into that collection without snapping through a completed intermediate state.
- Back to tree, Escape and closing a photo restore the previous collection context, camera control and keyboard focus.
- Rapid repeated clicks leave one final active collection and one active GSAP transition.
- Escape dismisses the index before the collection beneath it. Leaving the collection restores the prior orbit and zoom.

## M2 release requirements

- The demo build contains synthetic content only. Pages uses `/midnight-memories/` and Workers uses `/`.
- Initially request only the ten featured thumbnails. Load additional thumbnails per page, cancel obsolete requests and fetch originals on demand. A slow or failed image must leave navigation usable.
- On controlled hosts, fingerprinted bundles and fonts cache for one year. HTML revalidates. Mutable media expires after one day. Missing JS must return 404 without an immutable policy.
- Personal content is selected by a separate ignored manifest and is never included in the public build.

## M2.1 and M3 acceptance

- Public development and production builds exclude the private manifest, credentials, PIN and private images. The synthetic sample and personal build each have an independent output. A missing personal configuration must fail the build.
- With the optional gate enabled, typing, tapping, Backspace and Reset work. Invalid input clears all six indicators. Only success starts the manifest and renderer requests. Reload locks again. Keep personal metadata generic and request no indexing. Anyone with frontend access can bypass this UX.
- Hover the cream envelope for a glow. Open it from the tree or index. The orbit pauses, the camera moves toward the hanging seal and the paper unfolds into an editable invitation. Skip or Escape works during the letter animation. Repeated activation must leave one dialog. Closing restores the previous camera, group, page and focus. Reduced motion goes straight to the paper.
- Opening the optional player loads its controls. Explicit Play starts the first track request. Pause, seek, volume, mute and repeat remain independent of the scene. Display loading, playback and recoverable failure states. Use original audio in the demo.
- Preserve landscape and portrait proportions. Prefer a supplied medium image in the viewer. Allow full resolution on request. Missing files and CORS errors must leave the controls usable. Motion Photo offers manual muted video playback and a still fallback. Never request video on arrival.
- Require separate verified hostnames for personal Cloudflare and Nginx deployments. Verify a single artifact across both platforms. Keep the public demo independent and provide rollback on both targets.

## M3.1 immersive art direction

- Keep the tree central. Show a single compact index, with no permanent category row or second envelope in the header. A hanging clasp, thread and wax seal connect the invitation to the ribbon.
- Use distinct branch lighting, occasional glints, fine gold edges and depth-dependent snow. Retain the seeded 10,000-point tree and one renderer.
- Let the seal lift, flap turn and paper unfold before the words appear. Keep folds out of the finished text. Load handwriting locally when opening the invitation.
- Verify the same public files at both `/` and `/midnight-memories/`. Development content preferences must never select a release profile.

## M3.3 interaction and art direction

- Selecting a settled photo begins from that card's projected screen rectangle. The viewer image grows from the card position, preserves its initial rotation during entry, and settles into the existing editorial layout.
- The viewer dims and blurs the tree during entry. The photo appears before the date, title and note. Previous and next replace the image with a short directional transition. Closing reverses toward the currently selected tree card and restores the collection context.
- Pointer movement uses the existing raycaster and renderer. A GPU pointer field adds restrained particle brightness, size and displacement, a short velocity wake and a local ribbon highlight. Hovering a card also lifts its frame, cord and clasp.
- Pointer feedback stops under reduced motion, modal state, WebGL loss and scene disposal. The effect must not loop through the 10,000 particle positions on the main thread.
- The hand-control boundary remains a disabled-by-default POC. It may start only after an explicit action, must stop its worker and media tracks, and must fall back to mouse and keyboard on missing adapters, denied permission or worker failure.

## Boundaries

Desktop Chrome is the primary target. Physical mobile validation, Apple-specific Live Photo playback and real personal content remain pending. There is no backend, account system, analytics or hand tracking. There is no measured hardware claim.

## M3.2 personal content

- Local media preparation accepts JPEG, PNG, WebP, AVIF and HEIC, preserves aspect ratio and keeps originals outside generated web variants.
- The local CLI generates hashed thumbnail, medium and full WebP files plus a non-destructive Manifest draft.
- Personal authoring remains file-based through the ignored Manifest and experience configuration. No browser editor or upload backend is required.
- Personal validation rejects unsafe remote HTTP media, missing local assets, symlinks and incomplete Live Photo pairs.
- The public build remains synthetic and must not import `private/` or `dist-personal/`.

## M3.2 deployment acceptance

- Cloudflare Personal uses a separate Worker and a separately verified hostname.
- Personal deployment checks the existing Worker mapping before upload and never changes DNS.
- VPS deployment stages a content-hashed release, validates Nginx, switches `current` atomically and supports rollback.
- Cloudflare authentication, hostname ownership, TLS and VPS destination must be verified before production activation.
