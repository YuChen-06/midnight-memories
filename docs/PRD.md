# Christmas Tree Memory — A Little Christmas World

## Experience

The visitor arrives through a restrained cinematic reveal at a night lake. A star and a gold ribbon trace a luminous tree of individual lights. A slow orbit reveals small prints hung from the spiral. The scene stays mounted as the visitor moves between a collection, a single story and the tree.

The public demo uses five collections, 50 synthetic memories and ten featured ornaments. Content edits determine membership and featured status. A group may contain more than ten memories.

## Desktop acceptance

1. Open the page with WebGL 2 enabled. Over roughly 5.5 seconds, the sky lights up, particles gather, the star ignites, the ribbon draws and prints settle. The title and subtitle appear last. Skip Intro, Escape and keyboard navigation must work during the reveal. No music, PIN or camera permission interrupts the visit.
2. Orbit through a full turn, drag vertically and zoom to both limits. Dragging across a photo must not open it. Automatic motion resumes after idle unless paused, reduced or still hovering over a target.
3. Select a photo. Its illustration, date, title and note appear. Previous and next wrap within the featured photos. Close returns to the same camera view.
4. Select a ribbon symbol or matching collection button. The marker lights up, nearby particles respond and a curved row unfolds. The visitor can turn pages for larger groups, read memories within the group and return to the tree.
5. Use keyboard focus, Enter, arrow keys and Escape. With reduced motion enabled the initial scene stays still and reveals are immediate.
6. Resize the viewport and switch tabs. A lost context displays a restoration message. Without WebGL 2 the collection buttons open the same DOM reader directly.

## M1.5 transition acceptance

- A collection button opens its memories, and clicking the active collection again returns to the tree.
- Selecting another collection during an active transition continues into that collection without snapping through a completed intermediate state.
- Back to tree, Escape and closing a photo restore the previous collection context, camera control and keyboard focus.
- Rapid repeated clicks leave one final active collection and one active GSAP transition.
- Skip Intro completes the reveal immediately. Reduced motion starts in the settled state.

## M2 release requirements

- The demo build contains synthetic content only. Pages uses `/midnight-memories/` and Workers uses `/`.
- Initially request only the ten featured thumbnails. Load additional thumbnails per page, cancel obsolete requests and fetch originals on demand. A slow or failed image must leave navigation usable.
- On controlled hosts, fingerprinted bundles and fonts cache for one year. HTML revalidates. Mutable media expires after one day. Missing JS must return 404 without an immutable policy.
- Personal content is selected by a separate ignored manifest and is never included in the public build.

## M2.1 and M3 acceptance

- Public development and production builds exclude the private manifest, credentials, PIN and private images. The synthetic sample and personal build each have an independent output. A missing personal configuration must fail the build.
- With the optional gate enabled, typing, tapping, Backspace and Reset work. Invalid input clears all six indicators. Only success starts the manifest and renderer requests. Reload locks again. Keep personal metadata generic and request no indexing. Anyone with frontend access can bypass this UX.
- Hover the cream envelope for a glow. Open it from the tree or toolbar. The orbit pauses, the camera moves toward the hanging seal and the paper unfolds into an editable invitation. Skip or Escape works during animation. Repeated activation must leave one dialog. Closing restores the previous camera, group, page and focus. Reduced motion goes straight to the paper.
- Opening the optional player loads its controls. Explicit Play starts the first track request. Pause, seek, volume, mute and repeat remain independent of the scene. Display loading, playback and recoverable failure states. Use original audio in the demo.
- Preserve landscape and portrait proportions. Prefer a supplied medium image in the viewer. Allow full resolution on request. Missing files and CORS errors must leave the controls usable. A Live Photo offers manual muted video playback and a still fallback. Never request video on arrival.
- Require separate verified hostnames for personal Cloudflare and Nginx deployments. Verify a single artifact across both platforms. Keep the public demo independent and provide rollback on both targets.

## Boundaries

Desktop Chrome is the primary target. Physical mobile validation, Apple-specific Live Photo playback and real personal content remain pending. There is no backend, account system, analytics or hand tracking. There is no measured hardware claim.
