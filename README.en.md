# Christmas Tree Memory

[中文](README.md) · English

Turn the tree, open a photo, and follow the golden ribbon to a letter.

[![Download the nine-second tour of a blue Christmas tree, a snowman with a note, and a letter unfolding as its ribbon comes loose](docs/screenshots/tour.gif)](https://raw.githubusercontent.com/YuChen-06/midnight-memories/main/docs/screenshots/tour.mp4)

**[Open the tree](https://tree.ychub.xyz/)**

## Where to start

- Tap the gold snowflake near the top of the tree to open **First Snow**. Whose hat is the snowman wearing in photo 5? The note beside the photo gives it away.
- Go back to photo 3 and choose **Play Motion Photo** to see snow falling under the streetlights. Look for a little train in photo 6.
- Tap the gold tree to open **Christmas**. Swipe or drag left across the prints to turn the page. Tap an empty spot to return to the tree and look for the red wax seal.

The five albums contain 50 synthetic photos. The animations, music and letter were also made for this demo.

<details>
<summary>A closer look</summary>

[Full tree](docs/screenshots/tree.webp) · [Tour file (9-second silent MP4)](docs/screenshots/tour.mp4)

![Ten winter prints from First Snow curve around the foot of the tree](docs/screenshots/collection.webp)

![A snowman in a black hat and red scarf at sunset, with a note on the right](docs/screenshots/viewer.webp)

![An open letter inviting you to meet beneath the tree at the first snowfall](docs/screenshots/letter.webp)

</details>

<details>
<summary>Keyboard, sound, hand control and reading mode</summary>

- Use **Tab** to reach the album index and **Enter** to open it. **←** and **→** turn pages in an album or move between individual photos. Press **Esc** to go back.
- If the music hasn’t started, press play. When you open a film, it tries to play once with sound. The background music softens while the soundtrack plays. If your browser blocks playback, choose **开启原声** (unmute) or **播放视频** (play video).
- To stir the starlight with your palm, select the hand icon, then **启用手势** (enable hand control). The camera starts only when you opt in. Images stay on your device. Folding the preview leaves the camera on. Select the hand icon again to stop it.
- Without WebGL, use the illustrated tree or the album index. If the interactive view fails to load, choose **直接阅读** (read directly).

</details>

## Make your own tree

With Node.js 24, run `npm ci` and then `npm run dev -- --mode demo` from the repository root to preview the demo.

To add your own photos, write a letter or choose music, follow the [author guide](docs/AUTHOR.md) (in Chinese).

[GitHub Pages mirror](https://yuchen-06.github.io/midnight-memories/) · [References and credits](docs/REFERENCES.md)

No license has been specified for the project as a whole. Third-party components retain their own licenses.
