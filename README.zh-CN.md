# Christmas Tree Memory

**圣诞树 Memory · A Little Christmas World**

[English](README.md) · [在 GitHub Pages 体验当前版本](https://yuchen-06.github.io/midnight-memories/) · [Cloudflare 原版演示](https://christmas.ychub.xyz/) · [GitHub 仓库](https://github.com/YuChen-06/midnight-memories)

Christmas Tree Memory 是一份可以亲手探索的冬日礼物。转动午夜湖畔的圣诞树，沿金色缎带展开一组回忆，翻看照片和手记，再找找藏在枝间的火漆信封。

公开演示包含五个分组、50 幅合成插画和虚构的日期与手记。建议使用桌面 Chrome 体验。

![粒子圣诞树](docs/screenshots/tree.webp)

[观看 9 秒短片，从圣诞树、相册到拆信](docs/screenshots/tour.mp4)

| 展开初雪相册 | 查看相片和手记 |
| --- | --- |
| ![弧形排列的相片](docs/screenshots/collection.webp) | ![相片详情](docs/screenshots/viewer.webp) |

## 功能与操作

10,000 个粒子聚成树形，树顶星亮起，金色缎带绕过枝头，十张精选照片缓缓落定。开场约 5.5 秒，期间误触不会打断动画。开启系统的「减少动态效果」后会直接进入场景。

| 想做什么 | 操作 |
| --- | --- |
| 探索圣诞树 | 拖动旋转，滚轮缩放。停止操作后会恢复自动旋转，右上角可暂停。 |
| 展开回忆 | 悬停金色图标查看组名。点击后照片在树下展开，点其他图标直接切组，再点当前图标收起。 |
| 阅读手记 | 点照片或选 **Open photo**，用 ← 和 → 翻阅。Escape 逐层返回，**Back to tree** 恢复原来的视角。 |
| 用键盘操作 | 用 Tab 选中左下角 **Memories**，按 Enter 打开索引，再按 Tab 选择。无法使用 WebGL 2 时也能从这里阅读。 |
| 拆信 | 点击树上信封，或从 **Memories → Open invitation** 进入。拆信动画可单独跳过，也可以随时关闭。 |
| 听音乐 | 展开右下角播放器，首次点击播放才加载 24 秒原创合成音轨。支持暂停、拖动进度、音量、静音、循环和收起。 |

![合成邀请信示例](docs/screenshots/letter.webp)

## 架构

Vite 构建原生 TypeScript 应用。单个 Three.js 场景负责粒子、镜头和拾取，GSAP 协调镜头、相册和信件动画。原生 HTML 对话框负责阅读与焦点管理。公开版和个人版共用启动逻辑，分别选择内容，独立输出。详见[架构与实测包体](docs/ARCHITECTURE.md)。

## 本地开发

环境要求 Node.js 24 和 npm。

```bash
npm ci
npm run dev
```

打开 Vite 输出的本地地址。建议使用桌面 Chrome。

```bash
npm run check
npm test
npm run build
npm run preview
```

`build` 包含类型检查，`preview` 在本地查看 `dist/`。验证不同环境时可运行以下命令。

```bash
npm run build:demo
npm run build:pages
npm run build:sample
npm run test:browser
```

如果 Playwright 没有本地 Chromium，可以先运行 `npx playwright install chromium`，或者设置 `PLAYWRIGHT_EXECUTABLE_PATH`。浏览器测试在临时目录构建 Pages 与合成个人版，检查交互、资源请求、音频、锁屏和媒体回退。设置 `NGINX_BINARY` 指向可信的本地 Nginx 后，`npm test` 还会验证隔离的 HTTPS 站点。

## 构建模式

| 命令 | 内容 | 输出 |
| --- | --- | --- |
| `npm run build:demo` | 公开合成演示 | `dist/`，相对路径 |
| `npm run build:pages` | 同一份公开产物 | `dist/`，挂载到 `/midnight-memories/` |
| `npm run build:sample` | 可公开的个人模式合成样例 | `dist-sample/`，根路径 |
| `npm run build:personal` | 私人 Manifest 和配置 | `dist-personal/`，根路径 |

公开构建只能使用 `src/content/demo.ts` 和 `src/content/experience.ts`。Personal 构建通过 Vite alias 选择被 Git 忽略的 `private/manifest.ts` 和 `private/config.ts`。

Personal 构建会把配置和媒体送入前端。它不是安全边界。任何能访问构建结果的人都可能检查配置并读取公开可达的媒体 URL。

## Personal 配置

日常开发统一使用 `npm run dev`，默认进入公开演示。要体验锁屏，在被忽略的 `.env.local` 中设置 `CTM_CONTENT=sample` 后重启开发服务。公开测试码见 [preview.ts](private.example/preview.ts)。样例不会读取个人目录。初次建立个人版时复制模板，仅修改被忽略的副本。所有本地服务建议只绑定回环地址。

```bash
test -e private || cp -R private.example private
npm run build:personal
npm run preview:personal
```

要实时编辑个人版，在 `.env.local` 设置 `CTM_CONTENT=personal` 后重启 `npm run dev`。移除该设置即可恢复公开演示。构建与预览命令忽略此开发偏好。`private/config.ts` 保留 `privateBuild: true`，按需修改以下配置。

| 配置 | 设置 |
| --- | --- |
| `letter` | `enabled` 控制信封，填写标题、称呼、正文、邀请时间、地点、可选结语和署名。 |
| `music` | 启用后配置有权分享的 `src`、`title`、`loop` 和 0 到 1 的 `volume`。 |
| `softGate` | 模板默认关闭。启用时用六位数字字符串填写 `pin`，保留开头的零。解锁后再加载记忆清单和 3D 场景。 |

`private/manifest.ts` 默认导出 [Manifest](src/content/manifest.ts)。分组和照片各自使用唯一 ID，每组至少一张照片。每条记忆包含有效 `groupId`、标题 `title`、日期 `date`（`YYYY-MM-DD`）、手记 `note`、精选标记 `featured`、类型 `type`、缩略图 `thumbnail`、可选中图 `medium` 和大图 `image`。

## 个人媒体

参照[示例](private.example/manifest.ts)导入 `private/` 内的文件，也可以使用 HTTPS 地址。支持 JPEG、PNG、WebP 和浏览器可解码的 AVIF，保留原始宽高比。外部图片及跳转后的地址须允许站点来源的匿名 CORS 请求。仅对可以公开的文件使用 `Access-Control-Allow-Origin: *`。

保留离线原图。若本机 ImageMagick 支持 HEIC，可用下面的命令校正方向、移除元数据，导出三种尺寸。最长边可自行调整。

```sh
magick input.heic -auto-orient -strip -resize '320x320>' private/thumb.webp
magick input.heic -auto-orient -strip -resize '960x960>' private/medium.webp
magick input.heic -auto-orient -strip -quality 90 private/full.jpg
```

场景保留精选和当前页缩略图。详情优先加载中图，点击 **View full size** 再加载大图。动态照片 **Motion Photo** 沿用 `type: 'live-photo'`，需提供静态图 `photoSrc`、视频 `videoSrc` 和可选的秒数 `photoTime`。点击播放才请求静音视频，解码失败时保留静态图。Apple LivePhotosKit 和时间点同步留待后续适配。

## 部署

部署策略分为三个独立环境。

- Cloudflare Workers Static Assets 是个人生产环境的首选。
- GitHub Pages 是合成公开 Demo。
- VPS/Nginx 是备用静态部署，不覆盖已有站点、Docker 或 Supercoding 服务。

公开 Cloudflare Worker 是 `christmas-tree-memory-demo`，个人 Worker 必须使用不同名称。个人生产域名和 VPS 备用域名需要先确认，不能从示例值推断。

推送到 `main` 会自动检查并只发布 Pages 产物。同一个公开 `dist/` 可以部署到根路径或以 `/` 结尾的子路径。个人主站和备用站使用同一份已验证的 `dist-personal/`，通过版本号和原子软链接分别回滚。

```bash
npm run build:demo
npx wrangler deploy --dry-run
npm run build:personal
npx wrangler --config wrangler.personal.jsonc deploy --dry-run
```

部署、缓存、回滚和 Nginx release symlink 说明见 [`deploy/README.md`](deploy/README.md)。

## 缓存策略

- HTML 重新验证。
- 哈希 JS、CSS 和字体使用一年 immutable 缓存。
- 合成图片、背景和图标使用短期 revalidation。
- 可变 Manifest 使用短 TTL。
- 缺失 chunk 返回 404，不接收 HTML fallback。

## 安全与隐私

- 公共仓库仅保留合成样例和公开测试码，禁止提交个人照片、私人 URL、个人 PIN、API token 或 VPS 密码。
- Soft PIN 只是轻量体验门槛，不能保护文件。
- 真正的媒体保护需要服务端校验、Cloudflare Access 或其他服务端授权。
- `noindex` 与 `robots.txt` 仅约束搜索引擎。需要保密时同时保护站点和媒体源。

## Git 工作流

从 `main` 开短期分支。提交前检查 `git status --short`，逐项暂存，再执行 `git diff --cached --stat` 和 `git diff --cached --check`。检查新增媒体和生成物，依赖变更需同步提交锁文件。`public/` 会整体复制到公开产物，仅可存放合成演示素材。`private/`、`.env*`、`.dev.vars*`、构建目录及 `.wrangler/` 均应保持忽略。

## 灵感与致谢

| 参考 | 研究内容 |
| --- | --- |
| Timo8848、moleculemmeng020425 | 螺旋照片布局、粒子和辉光 |
| particle-cinema | 场景组织与粒子响应 |
| Canvas UI、React Bits | 渐显、缎带轮廓和卡片反馈 |
| Envelope-reveal、3D-Love-Letter | 火漆、纸张层次和展开时序 |
| Cormorant Garamond、DM Sans、Caveat | 本地字体，均采用 SIL OFL 1.1 |

[参考记录](docs/REFERENCES.md)列明固定提交、研究过的文件及随项目分发的资源。

## 路线图与文档

M3.1 以树上探索和拆信体验为核心。M3.2 接入真实内容并确认部署域名。M4 适配移动端和 Apple 动态照片，M5 保留可选手势交互。

- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [References](docs/REFERENCES.md)
- [Roadmap](docs/ROADMAP.md)
- [Deployment and rollback](deploy/README.md)

项目许可证尚待单独评审。第三方依赖遵循各自许可证。
