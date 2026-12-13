# Roadmap

## M1 — Interactive tree

The local milestone covers the particle tree, star, ribbon, ornaments, grouped browsing, DOM reader, synthetic content and separate build selection. Keep desktop interaction and visual checks in the release workflow.

## M1.5 — Polish

- Add the cinematic entrance, visible Skip Intro action and reduced-motion path.
- Keep collection controls as memory categories with toggle, direct switching, Back to tree and Escape behavior.
- Keep one WebGL renderer and one interruptible GSAP collection timeline.
- Verify Pages subpath assets, browser interaction coverage and media loading behavior.

## M2 — Release engineering

- Publish the synthetic demo through GitHub Pages and a Cloudflare Workers Static Assets preview.
- Keep HTML revalidation, immutable fingerprinted assets and short-lived mutable media caching.
- Prepare the isolated VPS release layout without changing an existing site.

## Later work

- Reserve `scene/ornaments/LetterOrnament` for the envelope pick target and `features/letter` for the invitation. Reuse the reader's camera lock and focus restoration.
- Reserve `features/music/MusicPlayer` for native HTML Audio with `preload="none"`. Load the track on explicit play. Provide pause, volume, loop, track title and optional mute independently of the scene.
- Reserve `features/soft-gate/SoftAccessGate` for an optional six-digit prompt in the personal build. Keep it disabled in the public demo. A client-side prompt cannot protect hosted files.
- Reserve `features/live-photo/LivePhotoPlayer` for optional playback with the existing still as fallback. Defer player dependencies until playback is in scope.
- Use native dynamic imports for the letter, player and music when requested. Load the gate only in enabled personal builds. Use server-side authorization or Cloudflare Access for real media protection.
- Check real desktop GPUs and high-DPI displays before tuning particle budgets. Follow with touch, small-screen composition and device-specific testing.
- Review media rights and licenses before publication. Cloudflare Workers Static Assets can serve the public `dist/` output. Hosting configuration and deployment remain separate work.
