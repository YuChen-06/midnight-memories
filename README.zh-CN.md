# Christmas Tree Memory

**[点亮圣诞树](https://tree.ychub.xyz/)** · [GitHub Pages 镜像](https://yuchen-06.github.io/midnight-memories/) · [9 秒预览](docs/screenshots/tour.mp4) · [English](README.md)

转动星光下的 3D 圣诞树，点开一张挂在枝头的相片，或沿着金色缎带找到一封信。五本相册收录了 50 张合成相片，没有 WebGL 的设备也能用插画阅读模式浏览。

在 **First Snow** 里，点开第 3 张看雪花飘落，第 6 张还能播放带声音的短片。两段动画均为本项目原创。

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
- 详情会先用缩略图完成飞入，再在同一画幅内交接脱敏高清图。手记显示在相册名下方，缺少手记时不会生成占位文字。
- 公开镜像可在你聚焦手势按钮或打开说明后预热资源。预热不会请求摄像头，真正取流仍只发生在点击 **启用手势** 之后。

## 本地运行

使用 Node.js 24，依次运行 `npm ci` 和 `npm run dev -- --mode demo` 预览合成树景。制作自己的相册可从 `private.example` 和[作者指南](deploy/README.md)开始。

## 致谢

项目使用 Vite、TypeScript、Three.js 和 GSAP 构建，项目本身尚未指定许可证。

[致谢与许可说明](docs/REFERENCES.md) · [GitHub](https://github.com/YuChen-06/midnight-memories)
