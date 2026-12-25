# Christmas Tree Memory

中文 · [English](README.en.md)

转一转圣诞树，点开枝头的照片。沿着金色缎带，还能找到一封信。

[![点击下载 9 秒高清导览。蓝色圣诞树下展开初雪相册，雪人旁浮现手记，金色丝带松开后露出信纸](docs/screenshots/tour.gif)](https://raw.githubusercontent.com/YuChen-06/midnight-memories/main/docs/screenshots/tour.mp4)

**[点亮圣诞树](https://tree.ychub.xyz/)**

## 从哪里开始

- 点树梢下的金色雪花，打开 **First Snow**。第 5 张里，雪人戴走了谁的帽子？点开照片，看看旁边的手记。
- 回到第 3 张，点 **Play Motion Photo** 看路灯下的雪。第 6 张里还有一列小火车。
- 点金色小树打开 **Christmas**，在相片上向左滑动或拖动，翻到第二页。点空白处回到树前，找找带红色蜡封的信。

五本相册共收录 50 张合成相片。动画、音乐和信件也都为演示而作。

<details>
<summary>看清细节</summary>

[完整树景](docs/screenshots/tree.webp) · [导览原文件（9 秒静音 MP4）](docs/screenshots/tour.mp4)

![First Snow 的十张冬日相片在树下排成弧线](docs/screenshots/collection.webp)

![夕阳下的雪人戴着黑帽子和红围巾，右侧写着一段手记](docs/screenshots/viewer.webp)

![展开的邀请信约你在初雪时到树下相见](docs/screenshots/letter.webp)

</details>

<details>
<summary>键盘、声音、手势与阅读模式</summary>

- 按 **Tab** 找到相册索引，按 **Enter** 打开。用 **←** **→** 翻页，打开照片后逐张浏览。按 **Esc** 返回。
- 如果没听到音乐，点播放器的播放键。打开短片时会尝试播放一次原声，背景乐随之变轻。若浏览器限制播放，点 **开启原声** 或 **播放视频**。
- 想用手掌拨动星光，点手掌图标，再选 **启用手势**。摄像头仅在你主动启用后打开，画面只在本机处理。收起预览后摄像头仍在运行，再点手掌图标即可关闭。
- 没有 WebGL 时，可从插画树或相册索引阅读。互动版加载失败时，选 **直接阅读**。

</details>

## 做一棵自己的树

先用 Node.js 24 在仓库根目录运行 `npm ci`，再运行 `npm run dev -- --mode demo` 预览示例。

想换上自己的照片、写信或配乐？从[作者指南](docs/AUTHOR.md)开始。

[GitHub Pages 镜像](https://yuchen-06.github.io/midnight-memories/) · [资料与致谢](docs/REFERENCES.md)

项目尚未指定整体许可证。第三方组件各自适用其原有许可。
