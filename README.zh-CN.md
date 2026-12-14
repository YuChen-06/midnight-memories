# Christmas Tree Memory

**圣诞树 Memory · A Little Christmas World**

[English](README.md) · [在 GitHub Pages 体验合成 Demo](https://yuchen-06.github.io/midnight-memories/) · [GitHub 仓库](https://github.com/YuChen-06/midnight-memories)

Christmas Tree Memory 是一个可以亲手探索的冬日世界。转动午夜湖畔的粒子圣诞树，沿着金色缎带发现五组记忆，翻看合成照片和手记，再找找藏在挂饰之间的火漆信封。

公开版本只使用虚构内容。真实照片、私人手记、音乐、PIN 和 hostname 只存在于被 Git 忽略的本地配置中。

![带有照片挂饰和五个金色标记的粒子圣诞树](docs/screenshots/tree.webp)

[观看圣诞树、相册和邀请信展开](docs/screenshots/tour.mp4)

| 回忆分组 | 相片阅读器 |
| --- | --- |
| ![弧形排列的冬日照片](docs/screenshots/collection.webp) | ![相片和手记阅读器](docs/screenshots/viewer.webp) |

## 功能与操作

- 10,000 个带种子的粒子构成圣诞树，包含星星、雪、午夜湖景和环境灯光。
- 金色缎带承载照片挂饰和五个可发现的记忆标记。
- 紧凑的 Memories 索引支持键盘操作和 WebGL fallback。
- 开场动画会忽略误触，并遵守系统的减少动态效果设置。
- 邀请信包含悬挂信封、火漆印章和分阶段纸张展开。
- 原生音乐播放器只在用户主动点击 Play 后加载。
- 独立 Personal 构建支持本地媒体、可选 Soft PIN 和 noindex。

| 想做什么 | 操作 |
| --- | --- |
| 探索圣诞树 | 拖动旋转，滚轮缩放。暂停按钮可以停止自动旋转。 |
| 展开回忆 | 悬停金色标记查看名称。点击展开记忆，点击其他标记直接切组，再点当前标记返回树景。 |
| 阅读记忆 | 点击已经停稳的照片。使用前后按钮浏览当前分组。Escape 逐层关闭。 |
| 打开 Memories | 用 Tab 选中 **Memories**，按 Enter 打开索引，再用键盘移动。 |
| 阅读邀请信 | 点击树上的信封，或从 Memories 选择 **Open invitation**。 |
| 听音乐 | 展开紧凑音乐控件并主动点击 Play。不会自动播放。 |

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

使用桌面 Chrome 打开 Vite 输出的本地地址。

```sh
npm run check
npm test
npm run build
npm run preview
```

浏览器测试使用本地 Playwright Chromium。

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

公开构建只使用 `src/content/demo.ts` 和 `src/content/experience.ts`。Personal 和 Sample 使用独立 alias 和输出目录。GitHub Actions 只发布合成 Pages 产物。

## Personal 内容

首次使用时复制被忽略的本地目录。

```sh
test -e private || cp -R private.example private
```

只编辑被忽略的副本。

- `private/manifest.ts` 保存分组、标题、日期、手记、精选状态和媒体引用。
- `private/config.ts` 保存邀请信、音乐设置和可选 Soft PIN。
- `private/` 可以保存本地媒体，不会进入公开构建。

Soft PIN 只是轻量体验门槛，不是身份认证。前端配置和直接媒体 URL 仍然可以被检查。

## Personal 媒体

本地媒体工具支持 JPEG、PNG、WebP、AVIF 和 HEIC。它使用 ImageMagick 校正方向、移除网页衍生图元数据、保留宽高比，并生成带内容哈希的缩略图、中图和 full WebP。原图不会被覆盖。

```sh
npm run personal:media -- prepare --input ./photos --output ./private/media
npm run personal:check
npm run build:personal
npm run preview:personal
```

目标文件已经存在时，工具不会覆盖 Manifest 草稿。请在使用草稿前确认日期、标题、分组和手记。远程媒体必须使用 HTTPS，并允许站点来源进行匿名 CORS 请求。HEIC 应在线下转换，因为浏览器原生支持不稳定。

Motion Photo 可以提供静态照片、视频和可选时间点。视频只在阅读器主动播放时加载。Apple 专用 Live Photo 同步留待后续里程碑。

## 部署

三个环境保持独立。

- GitHub Pages 是公开合成 Demo。
- Cloudflare Workers Static Assets 是 Personal 主平台。
- VPS 上的 Nginx 是 Personal 备用平台。

个人 hostname 只作为本地部署输入，不出现在公开 README 或公开配置中。公开 Wrangler 配置不包含 custom domain route。Personal 部署脚本会在上传版本前检查现有 Worker mapping。

```sh
npm run build:demo
npx wrangler deploy --dry-run
npm run build:personal
npx wrangler --config wrangler.personal.jsonc deploy --dry-run
```

远程操作前请阅读[部署与回滚指南](deploy/README.md)。不要把 `dist-personal/` 上传到公开 Demo Worker，也不要在发布流程中修改 DNS。

## 隐私

公开仓库只保留合成媒体和虚构手记。禁止提交以下内容。

- `private/`
- `.env*`
- `.dev.vars*`
- `dist-personal/`
- 私人 URL、PIN、凭据和 API token

`noindex`、`robots.txt`、Soft PIN 和 Git ignore 都不是访问控制。真正的隐私保护需要同时在站点和媒体源上使用服务端授权。

## 灵感与致谢

[docs/REFERENCES.md](docs/REFERENCES.md) 区分设计灵感、实现研究和随项目发布的资源。参考项目用于视觉和工程决策，不是运行时依赖。

## 路线图

- M1 和 M1.5 已完成，包含交互树和打磨后的过渡。
- M2 和 M2.1 已完成，包含公开发布检查和隔离部署预案。
- M3 和 M3.1 已完成，包含邀请信、音乐、Soft PIN、Personal 构建和沉浸式视觉。
- M3.2 负责本地媒体导入、内容创作和生产部署准备。
- M4 负责移动端验证和 Apple Live Photo 兼容性。
- M5 保留可选高级手势。

请阅读[产品需求](docs/PRD.md)、[架构说明](docs/ARCHITECTURE.md)、[参考记录](docs/REFERENCES.md)、[路线图](docs/ROADMAP.md)和[部署指南](deploy/README.md)。

项目许可证尚待单独评审。第三方依赖遵循各自许可证。
