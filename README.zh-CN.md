# Christmas Tree Memory

**A Little Christmas World** · 一棵可以探索回忆的 3D 圣诞树

[English](README.md) · [在 GitHub Pages 体验合成 Demo](https://yuchen-06.github.io/midnight-memories/) · [GitHub 仓库](https://github.com/YuChen-06/midnight-memories)

Christmas Tree Memory 是一个可以亲手探索的冬日世界。转动午夜湖畔的粒子圣诞树，沿着金色缎带发现五组记忆，翻看合成照片和手记，再找找藏在挂饰之间的火漆信封。

公开版本只使用虚构内容。真实照片、私人手记、音乐、PIN 和 hostname 只存在于被 Git 忽略的本地配置中。

![带有照片挂饰和五个金色标记的粒子圣诞树](docs/screenshots/tree.webp)

[用 9 秒看圣诞树、相册和邀请信依次展开](docs/screenshots/tour.mp4)

| 回忆分组 | 相片阅读器 |
| --- | --- |
| ![弧形排列的冬日照片](docs/screenshots/collection.webp) | ![相片和手记阅读器](docs/screenshots/viewer.webp) |

## 功能与操作

- 10,000 个带种子的粒子构成圣诞树，包含星星、雪、午夜湖景和环境灯光。
- 金色缎带承载照片挂饰和五个可发现的记忆标记。
- 鼠标划过枝叶时会留下短暂的星光。悬停在照片上，金色夹子和上方的缎带会一起亮起。
- 紧凑的 Memories 索引支持键盘操作和 WebGL fallback。
- 开场动画会忽略误触，并遵守系统的减少动态效果设置。
- 邀请信包含悬挂信封、火漆印章和分阶段纸张展开。
- 原生音乐播放器只在用户主动点击 Play 后加载。
- 独立 Personal 构建支持本地媒体、可选 Soft PIN 和 noindex。

| 想做什么 | 操作 |
| --- | --- |
| 探索圣诞树 | 拖动旋转，滚轮缩放。暂停按钮可以停止自动旋转。 |
| 展开回忆 | 悬停金色标记查看名称。点击展开记忆，点击其他标记直接切组，再点当前标记返回树景。 |
| 阅读记忆 | 点击树上的挂照或分组中已停稳的卡片。照片先放大，手记随后浮现。用 ← 和 → 浏览精选照片或当前分组。按 Escape 返回原视角。 |
| 打开 Memories | 用 Tab 选中 **Memories**，按 Enter 打开索引，再用键盘移动。 |
| 阅读邀请信 | 点击树上的信封，或从 Memories 选择 **Open invitation**。可以跳过展开动画，也可以随时关信。 |
| 听音乐 | 展开音乐控件并点击 Play。可以拖动进度条、调节音量、静音、循环播放或收起播放器。 |

![可编辑日期、地点和署名的示例邀请信](docs/screenshots/letter.webp)

## 架构

项目保持一个 Vite 应用、一个 Three.js Renderer 和一个场景。原生 TypeScript 负责应用状态，Three.js 负责树和挂饰，GSAP 负责可中断的过渡，原生 HTML 负责对话框、焦点和 fallback 阅读。

可选功能独立加载。

- Letter 使用延迟加载模块和本地字体。
- Music 使用一个 `preload="none"` 的原生 `HTMLAudioElement`。
- Soft PIN 在 Personal Manifest 和场景之前加载。
- Motion Photo 使用静态照片和手动静音视频播放，并保留 fallback。
- Personal 媒体使用共享纹理请求和有上限的缩略图驻留。

详细生命周期和实测构建信息见[架构文档](docs/ARCHITECTURE.md)。

## 本地开发

环境要求 Node.js 24 和 npm。

```sh
npm ci
npm run dev
```

使用桌面 Chrome 打开 Vite 输出的本地地址。开发和预览服务都应只监听本机回环地址。

```sh
npm run check
npm test
npm run build
npm run preview
```

首次运行浏览器测试前，执行一次 `npx playwright install chromium`，或将 `PLAYWRIGHT_EXECUTABLE_PATH` 设为兼容的 Chromium 可执行文件路径。

```sh
npm run test:browser
```

设置 `NGINX_BINARY` 指向可信的本地 Nginx 可执行文件后，部署测试会额外验证隔离 HTTPS 站点。

## 构建模式

| 命令 | 内容 | 输出 |
| --- | --- | --- |
| `npm run build:demo` | 公开合成 Demo | `dist/` |
| `npm run build:pages` | GitHub Pages 合成产物 | `dist/` |
| `npm run build:sample` | 合成 Soft PIN 样例 | `dist-sample/` |
| `npm run build:personal` | 被忽略的本地 Personal 内容 | `dist-personal/` |

GitHub Pages 托管公开演示。GitHub Actions 将 `build:pages` 生成的合成 Demo 发布到 `/midnight-memories/`。公开构建读取 `src/content/demo.ts` 和 `src/content/experience.ts`。`public/` 只能存放合成内容，因为 Vite 会复制其中的所有文件，包括清单未引用的文件。

## Personal 内容

首次使用时，将示例复制到 Git 忽略的本地目录。

```sh
test -e private || cp -R private.example private
```

只编辑被忽略的副本。请将 `private/config.ts` 中的 `privateBuild` 保持为 `true`。

| `private/config.ts` 中的配置项 | 设置方法 |
| --- | --- |
| `letter` | 将 `enabled` 设为 `false` 可隐藏信封。可编辑标题 `title`、称呼 `greeting`、正文 `body`、日期 `invitationDate`、地点 `invitationLocation`、可选结语 `closing` 和署名 `signature`。 |
| `music` | 设置开关 `enabled`、音源 `src`、曲名 `title`、循环播放 `loop` 和音量 `volume`（0 到 1）。可导入本地曲目或使用有权分享的 HTTPS 地址。 |
| `softGate` | 模板默认将 `enabled` 设为 `false`。启用时改为 `true`，并将 `pin` 写成六位数字字符串，以保留开头的零。 |

`private/manifest.ts` 需默认导出一个 [Manifest](src/content/manifest.ts)。分组和记忆的 ID 各自唯一，每组至少包含一条记忆。每条记忆需要填写已有的 `groupId`、`title`、`date`（`YYYY-MM-DD`）、`note`、`featured`、`type`、缩略图 `thumbnail` 和大图 `image`。中图 `medium` 可选。

实时编辑时，在 Git 忽略的 `.env.local` 中设置 `CTM_CONTENT=personal`，然后重启 `npm run dev`。如需用合成内容体验 PIN 解锁，设置 `CTM_CONTENT=sample` 并使用[示例配置](private.example/preview.ts)中的测试码。示例模式不会读取 `private/`。删除该设置并重启即可回到 Demo。构建和预览均忽略此设置。

## Personal 媒体

将原始文件保存在仓库外。安装 ImageMagick 6 或 7，并确认它能解码所用的图片格式（JPEG、PNG、WebP、AVIF 或 HEIC）。将 `/outside/repo` 替换为原始文件目录。方括号表示可选参数，所列输出路径为默认值。

```text
npm run personal:media -- prepare --input /outside/repo [--motion] [--output private/media] [--draft private/manifest.draft.ts]
```

- 媒体和草稿都只能输出到 `private/` 下。工具保留原始文件，对字节完全相同的输入去重，也不会覆盖已有草稿。再次导入时可用 `--draft` 指定新路径。
- ImageMagick 会校正图片方向并移除图片元数据。缩略图、中图和大图均为 WebP，最长边分别限制在 320、960 和 2400 像素。转换时保留宽高比，不放大小图。
- 只有加上 `--motion` 才会导入与静态照片同名（扩展名除外）的 MOV 或 MP4 文件。**视频会原样复制，保留可能暴露位置或拍摄时间的元数据。** 分享前请先检查。

使用草稿前请核对日期。工具按 UTC 从文件修改时间（`mtime`）提取日期，可能与拍摄日期不同。请同时检查标题、分组、手记和精选状态。已有清单可手动合并条目。如需直接使用整份默认草稿，在 `private/manifest.ts` 中写入以下一行。

```ts
export { default } from './manifest.draft'
```

手动添加条目时，可[参照示例导入本地文件](private.example/manifest.ts)，也可填写 HTTPS 地址。跨域媒体的重定向响应和最终响应都需要允许来自站点源的匿名 CORS 请求。只有明确公开的文件才应使用 `Access-Control-Allow-Origin: *`。

如需使用 Motion Photo，将 `type` 设为 `'live-photo'`，填写 `photoSrc` 和 `videoSrc`，还可用 `photoTime` 指定时间点（秒）。阅读器只在用户主动播放时加载静音视频，播放失败时仍可查看静态照片。Apple Live Photo 同步计划在 M4 实现。

## 预览与部署

```sh
npm run personal:check
npm run preview:personal
```

`personal:check` 会校验内容，构建一次 `dist-personal/`，并生成 Git 忽略的校验文件 `.ctm-personal.sha256`。预览或部署时直接使用这份产物，无需重新构建。修改后请重新运行检查。

Personal 以 Cloudflare Workers Static Assets 为主部署平台，以 VPS 上的 Nginx 为备用平台。主机名只在本地配置。切勿将 `dist-personal/` 发布到 GitHub Pages。上传前请阅读[部署与回滚指南](deploy/README.md)。发布时请勿修改 DNS。

## 隐私

请将以下文件和信息保留在 Git 之外。

- `private/`
- `.env*`
- `.dev.vars*`
- `dist-personal/`
- `.ctm-personal.sha256`
- 私人 URL、PIN、凭据和 API token

删除或忽略文件不会清除 Git 历史中的旧副本。公开仓库前请检查提交历史，并轮换任何已泄露的凭据。

Soft PIN 让清单和场景在解锁后才加载。访问者仍可检查前端配置、分享媒体直链。PIN、`noindex` 和 `robots.txt` 都无法限制访问。请在站点和媒体源上同时实施服务端授权。

## 灵感与致谢

| 参考 | 研究内容或使用方式 |
| --- | --- |
| Timo8848、moleculemmeng020425 | 螺旋照片布局、粒子和辉光 |
| particle-cinema | 场景组织与粒子响应 |
| Canvas UI、React Bits | 渐显、缎带轮廓和卡片反馈 |
| KD-Long、Wlarskog | 指针投影和实验性输入处理 |
| Envelope-reveal、3D-Love-Letter | 火漆、纸张层次和展开时序 |
| Cormorant Garamond、DM Sans、Caveat | 本地字体，均采用 SIL OFL 1.1 |

[参考记录](docs/REFERENCES.md)列明固定提交，并区分设计灵感、实现研究和随项目发布的资源。

## 路线图

- M1 和 M1.5 已完成，包含交互树和打磨后的过渡。
- M2 和 M2.1 已完成，包含公开发布检查和隔离部署预案。
- M3 和 M3.1 已完成，包含邀请信、音乐、Soft PIN、Personal 构建和沉浸式视觉。
- M3.2 已完成，包含本地媒体导入、基于文件的内容创作和生产部署检查。
- M3.3 已完成照片连续转场、鼠标与灯光互动，以及邀请信的排版优化。
- M3.4 等待真实照片、手记、邀请信正文、授权音乐和经验证的部署目标。
- M4 负责移动端验证和 Apple Live Photo 兼容性。
- M5 在独立的 [Worker 实验](docs/ARCHITECTURE.md#hand-control-boundary)中使用合成帧。当前应用不会申请摄像头权限。

请阅读[产品需求](docs/PRD.md)、[架构说明](docs/ARCHITECTURE.md)、[参考记录](docs/REFERENCES.md)、[路线图](docs/ROADMAP.md)和[部署指南](deploy/README.md)。

项目许可证尚待单独评审。第三方依赖遵循各自许可证。
