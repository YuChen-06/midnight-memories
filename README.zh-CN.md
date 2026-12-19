# Christmas Tree Memory

**[点亮圣诞树](https://christmas.ychub.xyz/)** · [GitHub Pages 镜像](https://yuchen-06.github.io/midnight-memories/) · [9 秒预览](docs/screenshots/tour.mp4) · [English](README.md)

沿着 3D 圣诞树上的金色缎带，翻开五本相册里的 50 段图文回忆。

主站和 GitHub Pages 镜像均使用合成素材和虚构故事。

![午夜湖畔，星光照亮蓝色的圣诞树，缎带上挂着相片和信封](docs/screenshots/tree.webp)

| 初雪相册 | 门廊的灯 | 一封邀请信 |
| --- | --- | --- |
| ![冬日相片排成一道弧线](docs/screenshots/collection.webp) | ![雪中的小木屋和一段手记](docs/screenshots/viewer.webp) | ![展开的信纸上写着在午夜树下相见的邀请](docs/screenshots/letter.webp) |

## 逛逛这棵树

- 拖动旋转，用双指或滚轮缩放。点击金色图标打开相册，再点一次回到树前。
- 点击相片阅读手记，用 **←** 和 **→** 翻页，按 **Esc** 关闭。点击信封即可读信。
- 用 **Tab** 和 **Enter** 找到相册索引，方便用键盘浏览，WebGL 不可用时也能阅读。公开合成 Demo 会安静地尝试播放音乐，若浏览器要求手势，播放器会保留清晰的播放入口。
- 想用手势时，点手掌图标，再选 **启用手势**。张开手掌可以轻轻拨动附近的星光。手势不会选照片或操作按钮，摄像头画面只在设备上处理。
- 如果设备没有可用的 WebGL，会进入带完整树形主视觉的阅读模式。照片、相册和邀请信仍可从树旁入口打开，页面不会因为缺少 GPU 而留白。
- 手势资源只在你打开手势说明或准备启用时低优先级预热。预热不会请求摄像头，真正取流仍只发生在点击 **启用手势** 之后。

## 致谢

项目使用 Vite、TypeScript、Three.js 和 GSAP 构建，项目本身尚未指定许可证。

[致谢与许可说明](docs/REFERENCES.md) · [GitHub](https://github.com/YuChen-06/midnight-memories)
