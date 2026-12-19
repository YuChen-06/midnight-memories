# Christmas Tree Memory

**[Explore the tree](https://christmas.ychub.xyz/)** · [GitHub Pages mirror](https://yuchen-06.github.io/midnight-memories/) · [9-second tour](docs/screenshots/tour.mp4) · [简体中文](README.zh-CN.md)

Follow the gold ribbon around a 3D Christmas tree to discover 50 illustrated memories in five albums.

Both the main experience and the GitHub Pages mirror use synthetic media and fictional stories.

![A star above a tree of blue lights, hanging prints and a sealed envelope by the lake](docs/screenshots/tree.webp)

| First Snow | The Porch Light | A small invitation |
| --- | --- | --- |
| ![Winter prints arranged in an arc](docs/screenshots/collection.webp) | ![A cabin in the snow and a note about the porch light](docs/screenshots/viewer.webp) | ![The open invitation to meet under the midnight tree](docs/screenshots/letter.webp) |

## Explore

- Drag to rotate and pinch or scroll to zoom. Select a gold symbol to open an album, then select it again to return.
- Open a print, browse with **←** and **→**, and press **Esc** to close. Select the envelope to read the letter.
- Use **Tab** and **Enter** to reach the album index for keyboard access or when WebGL is unavailable. The public demo attempts a quiet music start and keeps the player available when the browser requires a gesture.
- For optional hand control, choose the hand icon and **Enable Hand Control**. An open palm gently stirs the nearby starlight. Hand input does not select photos or operate controls, and camera images stay on your device.
- When WebGL is unavailable, a complete tree-shaped reading view keeps the photos, albums and invitation readable instead of leaving a blank scene.
- Hand assets may warm after an explicit hand-control intent. This never requests the camera. `getUserMedia` still runs only after **Enable Hand Control**.

## Credits

Built with Vite, TypeScript, Three.js and GSAP. The project has no license of its own yet.

[Credits and licenses](docs/REFERENCES.md) · [GitHub](https://github.com/YuChen-06/midnight-memories)
