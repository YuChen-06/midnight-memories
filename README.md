# Christmas Tree Memory

**[Explore the tree](https://christmas.ychub.xyz/)** · [GitHub Pages mirror](https://yuchen-06.github.io/midnight-memories/) · [9-second tour](docs/screenshots/tour.mp4) · [简体中文](README.zh-CN.md)

Follow the gold ribbon around a 3D Christmas tree to discover 50 illustrated memories in five albums.

Enter your six-digit code on the main site. Music starts softly if your browser allows it. Sign out in Help or in the album index in reading mode. The GitHub Pages mirror opens directly. Both show the same synthetic illustrations and fictional stories.

![A star above a tree of blue lights, hanging prints and a sealed envelope by the lake](docs/screenshots/tree.webp)

| First Snow | The Porch Light | A small invitation |
| --- | --- | --- |
| ![Winter prints arranged in an arc](docs/screenshots/collection.webp) | ![A cabin in the snow and a note about the porch light](docs/screenshots/viewer.webp) | ![The open invitation to meet under the midnight tree](docs/screenshots/letter.webp) |

## Explore

- Drag to rotate and pinch or scroll to zoom. Select a gold symbol to open an album, then tap an empty area to return.
- Open a print, browse with **←** and **→**, and press **Esc** to close. Select the envelope to read the letter.
- Use **Tab** and **Enter** to reach the album index for keyboard access or when WebGL is unavailable. The public demo attempts a quiet music start and keeps the player available when the browser requires a gesture.
- Drag the track title or the minimized note to move the player. Minimizing preserves playback. Tap the note to reopen it. Use the arrow keys to nudge it and **Home** to reset. The chevron expands the controls. **Esc** closes help and returns focus to the question mark.
- For optional hand control, choose the hand icon and **Enable Hand Control**. An open palm gently stirs the nearby starlight. Hand input does not select photos or operate controls, and camera images stay on your device. Folding the preview keeps the camera active. Tap the hand icon again to stop it.
- When WebGL is unavailable, select a print or the envelope on the illustrated tree, or use the full index. If the app fails to load, choose **直接阅读** for a lightweight reader.
- The public mirror may prepare hand assets when you focus the hand button or open its explanation. This never requests the camera. `getUserMedia` still runs only after **Enable Hand Control**.

## Credits

Built with Vite, TypeScript, Three.js and GSAP. The project has no license of its own yet.

[Credits and licenses](docs/REFERENCES.md) · [GitHub](https://github.com/YuChen-06/midnight-memories)
