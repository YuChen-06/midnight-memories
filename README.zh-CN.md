# Christmas Tree Memory

**圣诞树 Memory · A Little Christmas World**

[English](README.md) · [Cloudflare 演示](https://christmas.ychub.xyz/) · [GitHub 仓库](https://github.com/YuChen-06/midnight-memories) · [GitHub Pages](https://yuchen-06.github.io/midnight-memories/)

Christmas Tree Memory 是一个面向桌面 Chrome 的沉浸式互动体验。转动午夜湖畔的粒子圣诞树，沿金色缎带展开一组回忆，翻看相片和手记，或拆开树上的火漆信封。

公开 Demo 只使用合成图片、合成日期和合成文字。项目使用 Vite、原生 TypeScript、Three.js、GSAP、HTML 和 CSS，不使用 React 或其他 UI 框架。

![粒子圣诞树](docs/screenshots/tree.webp)

| 展开初雪相册 | 查看相片和手记 |
| --- | --- |
| ![弧形排列的相片](docs/screenshots/collection.webp) | ![相片详情](docs/screenshots/viewer.webp) |

## 当前功能

- 10,000 个 GPU 动画粒子构成圣诞树。
- 金色扁平螺旋缎带、顶部星光、雪花和午夜湖背景。
- 10 个精选 Polaroid 挂件。
- 5 个数据驱动的记忆分组，共 50 条合成记忆。
- 分组展开、同组收起、跨组切换、返回树和 Escape 导航。
- OrbitControls 鼠标旋转、滚轮缩放和空闲自动旋转。
- 5.5 秒左右的入口动画、Skip Intro 和 reduced-motion 支持。
- 点击照片或通过 **Open photo** 打开详情，方向键切换记忆，Escape 逐层返回。
- 点击树上信封或右上角的 **Open invitation**，可跳过拆信动画，关闭后恢复镜头和键盘焦点。
- 右下角播放器支持播放、暂停、拖动进度、音量、静音和循环。首次点击播放才加载 24 秒的原创合成音轨。
- WebGL context loss、WebGL 不可用、标签页隐藏和资源释放处理。

![合成邀请信示例](docs/screenshots/letter.webp)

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
| `npm run build:demo` | 合成公开 Demo | `dist/`，根路径 |
| `npm run build:pages` | 合成 GitHub Pages Demo | `dist/`，`/midnight-memories/` |
| `npm run build:sample` | 可公开的个人模式合成样例 | `dist-sample/`，根路径 |
| `npm run build:personal` | 私人 Manifest 和配置 | `dist-personal/`，根路径 |

公开构建只能使用 `src/content/demo.ts` 和 `src/content/experience.ts`。Personal 构建通过 Vite alias 选择被 Git 忽略的 `private/manifest.ts` 和 `private/config.ts`。

Personal 构建会把配置和媒体送入前端。它不是安全边界。任何能访问构建结果的人都可能检查配置并读取公开可达的媒体 URL。

## Personal 配置

先运行 `npm run dev -- --mode sample` 体验锁屏，公开测试码见 [preview.ts](private.example/preview.ts)。样例不会读取个人目录。初次建立个人版时复制模板，仅修改被忽略的副本。所有本地服务建议只绑定回环地址。

```bash
test -e private || cp -R private.example private
npm run build:personal
npm run preview:personal
```

实时开发使用 `npm run dev -- --mode personal`。`private/config.ts` 保留 `privateBuild: true`，按需修改以下配置。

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

场景保留精选和当前页缩略图。详情优先加载中图，点击 **View full size** 再加载大图。`type: 'live-photo'` 需提供静态图 `photoSrc`、视频 `videoSrc` 和可选的秒数 `photoTime`。只有点击播放才请求视频，解码失败时保留静态图。Apple 专用播放和时间点同步留待后续适配。

## 部署

部署策略分为三个独立环境。

- Cloudflare Workers Static Assets 是个人生产环境的首选。
- GitHub Pages 是合成公开 Demo。
- VPS/Nginx 是备用静态部署，不覆盖已有站点、Docker 或 Supercoding 服务。

公开 Cloudflare Worker 是 `christmas-tree-memory-demo`，个人 Worker 必须使用不同名称。个人生产域名和 VPS 备用域名需要先确认，不能从示例值推断。

推送到 `main` 会自动检查并只发布 Pages 产物。两个公开版本共享 `dist/`，部署前须按目标重新构建。个人主站和备用站使用同一份已验证的 `dist-personal/`，通过版本号和原子软链接分别回滚。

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

- 公共仓库不包含个人照片、个人 URL、PIN、API token 或 VPS 密码。
- Soft PIN 只是轻量体验门槛，不能保护文件。
- 真正的媒体保护需要服务端校验、Cloudflare Access 或其他服务端授权。
- `noindex` 与 `robots.txt` 仅约束搜索引擎。需要保密时同时保护站点和媒体源。

## Git 工作流

从 `main` 开短期分支。提交前检查 `git status --short`，逐项暂存，再执行 `git diff --cached --stat` 和 `git diff --cached --check`。检查新增媒体和生成物，依赖变更需同步提交锁文件。`public/` 会整体复制到公开产物，仅可存放合成演示素材。`private/`、`.env*`、`.dev.vars*`、构建目录及 `.wrangler/` 均应保持忽略。

## 文档

- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [References](docs/REFERENCES.md)
- [Roadmap](docs/ROADMAP.md)
- [Deployment and rollback](deploy/README.md)

项目许可证尚待单独评审。第三方依赖遵循各自许可证。
