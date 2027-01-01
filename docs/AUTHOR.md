# 换图、写信与换歌

共享的标题、语言、金色强调色和信封提示位于 `src/content/author.ts` 导出的 `author` 对象中。这些文字会随站点公开。私人内容只写入被 Git 忽略的 `private/` 目录，不要修改 `public/` 或合成数据。

首次准备时，如果还没有 `private/`，先把 `private.example/` 复制为 `private/`。下面的示例使用样例自带的图片。

## 照片清单

编辑 `private/manifest.ts`：

```ts
import { defineAlbum } from '../src/content/author'
import thumbnail from './lake-small.webp'
import image from './lake.webp'

export default defineAlbum({
  groups: [{ id: 'winter', title: '冬景', icon: 'snow' }],
  memories: [{ id: 'lake', groupId: 'winter', title: '湖面',
    featured: true, date: '2025-12-24', thumbnail, image, note: '雪落在湖边。' }],
})
```

照片按数组顺序展示，每条记录使用唯一 ID。日期不确定时可以省略；填写时必须使用真实存在的日历日期。主站的每个分组要明确指定一张代表图，为它设置 `featured: true`，不要依赖数组首项。`title` 可以是空字符串，此时访客详情会显示相册名和手记，不会自动拼接编号。手记可以留空，横图和竖图会按清单中的比例适配。

Live Photo 增加 `type: 'live-photo'`、`photoSrc` 和 `photoTime`。缺少影片时省略 `videoSrc`，保留可显示的静态图 `image`。普通视频使用 `type: 'motion-video'`，只在访客主动点击时播放原声。批量处理照片见[媒体工具](ARCHITECTURE.md#personal-media-tooling)。

## 信与音乐

编辑 `private/config.ts`：

```ts
import { defineExperience } from '../src/content/author'

export default defineExperience({
  privateBuild: true,
  letter: { body: '圣诞快乐。', signature: '冬夜邮局',
    invitationDate: '初雪时', invitationLocation: '湖边' },
})
```

换歌前先确认音频的使用授权。然后在模块中引入单首音频 `import src from './winter.mp3'`，并添加 `music: { src, title: '冬夜', volume: 0.4 }`。省略 `music` 时不会加载音乐。保留现有的门禁配置。

## 受保护的 Primary 内容包

受保护的主站可以在解锁后按需读取仓库外的内容包。包目录只允许包含 `content.json` 和 `media/` 下的 WebP、MP4；清单中的媒体路径必须以 `/primary-content/media/` 开头。内容包不会进入源码、Pages 或公开 Demo。`content.json` 只保存版本、展示清单和信件字段，不要放原始路径、GPS 信息、工作簿或候选记录。

作者需要先在包外保存复核表，确认每个具体媒体、裁剪、声音和文案的版本。`content.json` 中未替换的 `{{...}}` 占位符会被发布工具拒绝。确认完成后，用同一份包执行冻结和预演：

```sh
export MM_PRIMARY_AUDIO='/absolute/path/to/approved-track'
export MM_PRIMARY_CONTENT='/absolute/path/to/approved-package'
npm run build:primary
npm run primary:dry-run
```

`primary:dry-run` 会把内容包加入临时 Primary 产物，记录内容摘要、文件数和总字节数，并在上传前再次校验。不要把 `MM_PRIMARY_CONTENT` 指向 `private/`、原始照片目录或工作簿。候选包没有获得具体清单批准时，只能做本地试映，不能上传或切流。批准时在包外记录摘要和目标。上传和切流前，把已批准的摘要设置为本机环境变量 `MM_APPROVED_DIGEST`。每次变更后重新复核差异，不能用最新摘要自动覆盖授权。

## 本地预览

在已被忽略的 `.env.local` 中设置 `CTM_CONTENT=personal`，然后运行：

```sh
npm run dev -- --host 127.0.0.1
```

移除该设置并重启即可回到合成版。如果只想在合成版试听本机 MP3，可以用 `CTM_LOCAL_TRACK` 指向仓库外的音频文件。

## 发布

本地预览不会更新 Pages 或主站。Pages 只发布合成版；主站的单曲由仓库外的 `MM_PRIMARY_AUDIO` 内容包指定，需要另走[受保护的发布流程](../deploy/README.md#primary-runbook)。不要上传 `dist-personal`，客户端口令无法保护媒体直链。

## 合集提示、实况照片与字体

分组可以添加可选的 `hoverLabel`。它必须非空，最长 32 个 UTF-16 代码单元，用于指针、触屏和键盘提示；正式名称仍使用 `title`。图标可以使用 `microphone`、`burger`、`paw`、`rabbit`、`camera` 等已注册键。调整分组后，重新检查每组恰好有一张封面、原有媒体 ID 和手记关联保持不变，再重新生成包外的审批和冻结记录。

受保护站只为当前符合自动播放条件的 Web Live 提前准备视频。重播沿用当前元素；切换、关闭或进入后台时释放。阅读模式、节省流量和减少动态偏好下仍可手动播放。

信纸和短手记使用自托管的霞鹜文楷（LXGW WenKai）Regular 1.530。网页字体只从公开的 GB2312 字集、ASCII、通用标点和全角字符生成，许可会随构建写入 `font-licenses.txt`。不要用私人文案重新生成公开字体。
