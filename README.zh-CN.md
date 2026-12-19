# Christmas Tree Memory

**[点亮圣诞树](https://christmas.ychub.xyz/)** · [GitHub Pages 镜像](https://yuchen-06.github.io/midnight-memories/) · [9 秒预览](docs/screenshots/tour.mp4) · [English](README.md)

沿着 3D 圣诞树上的金色缎带，翻开五本相册里的 50 段图文回忆。

主站需要六位访问码。解锁后会尝试轻声播放音乐，可在帮助中退出，阅读模式下在相册索引退出。GitHub Pages 镜像可直接打开，两站展示相同的合成素材和虚构故事。

![午夜湖畔，星光照亮蓝色的圣诞树，缎带上挂着相片和信封](docs/screenshots/tree.webp)

| 初雪相册 | 门廊的灯 | 一封邀请信 |
| --- | --- | --- |
| ![冬日相片排成一道弧线](docs/screenshots/collection.webp) | ![雪中的小木屋和一段手记](docs/screenshots/viewer.webp) | ![展开的信纸上写着在午夜树下相见的邀请](docs/screenshots/letter.webp) |

## 逛逛这棵树

- 拖动旋转，用双指或滚轮缩放。点击金色图标打开相册，点空白处回到树前。
- 点击相片阅读手记，用 **←** 和 **→** 翻页，按 **Esc** 关闭。点击信封即可读信。
- 用 **Tab** 和 **Enter** 找到相册索引，方便用键盘浏览，WebGL 不可用时也能阅读。公开合成 Demo 会安静地尝试播放音乐，若浏览器要求手势，播放器会保留清晰的播放入口。
- 拖动曲名或最小化后的音符可以移动播放器。最小化会保留播放进度，轻点音符可重新展开。用方向键微调，按 **Home** 复位。点箭头展开控件，打开帮助后按 **Esc** 可回到问号按钮。
- 想用手势时，点手掌图标，再选 **启用手势**。张开手掌可以轻轻拨动附近的星光。手势不会选照片或操作按钮，摄像头画面只在设备上处理。右下角预览收起后仍在使用摄像头，点右上角手掌即可关闭。
- 如果设备没有可用的 WebGL，会进入带完整树形主视觉的阅读模式。点树上的相片或信封即可阅读，也可以使用完整索引。互动版加载失败时，选“直接阅读”打开精简版。
- 公开镜像可在你聚焦手势按钮或打开说明后预热资源。预热不会请求摄像头，真正取流仍只发生在点击 **启用手势** 之后。

## 致谢

项目使用 Vite、TypeScript、Three.js 和 GSAP 构建，项目本身尚未指定许可证。

[致谢与许可说明](docs/REFERENCES.md) · [GitHub](https://github.com/YuChen-06/midnight-memories)
