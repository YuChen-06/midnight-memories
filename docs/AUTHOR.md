# 换图、写信、换歌

共享标题、语言、金色强调色和信封提示在 `src/content/author.ts` 的 `author`。这些文字会公开。私人内容只写在 Git 忽略的 `private/`，不要改 `public/` 或合成数据。

第一次准备时，若没有 `private/`，复制一份 `private.example/` 为 `private/`。下面的合成示例直接使用随样例提供的图片。

**照片** · `private/manifest.ts`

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

按展示顺序排列照片，使用唯一 ID。日期不确定时省略，填写时必须是真实日历日期。主站每组明确指定一张代表图，给它加 `featured: true`，不要依赖数组首项。`title` 可以是空字符串，访客详情会显示相册名和手记，不会自动拼接编号。手记可留空，横竖图会按清单中的比例适配。Live Photo 增加 `type: 'live-photo'`、`photoSrc` 和 `videoSrc`，缺影片时省略 `videoSrc`，保留可显示的 `image`。普通视频使用 `type: 'motion-video'`，只在访客主动点击时播放原声。批量换图见[媒体工具](ARCHITECTURE.md#personal-media-tooling)。

**信与音乐** · `private/config.ts`

```ts
import { defineExperience } from '../src/content/author'

export default defineExperience({
  privateBuild: true,
  letter: { body: '圣诞快乐。', signature: '冬夜邮局',
    invitationDate: '初雪时', invitationLocation: '湖边' },
})
```

换歌时先确认使用授权，再在此模块引入单首音频 `import src from './winter.mp3'`，加上 `music: { src, title: '冬夜', volume: 0.4 }`。省略音乐则不加载。保留已有门禁配置。

**Primary 私密内容候选包** · 受保护主站可以在解锁后按需读取仓库外的内容包。包目录只允许 `content.json` 和 `media/` 下的 WebP、MP4，清单里的媒体路径必须是 `/primary-content/media/`，内容包不会进入源码、Pages 或公开 Demo。`content.json` 只包含版本、展示清单和信件字段，不要放原路径、GPS、工作簿或候选记录。

作者先在包外保存复核表，确认每个具体媒体、裁剪、声音和文案版本。`content.json` 中未替换的 `{{...}}` 占位符会被发布工具拒绝。完成确认后，使用同一份包做冻结和预演：

```sh
export MM_PRIMARY_AUDIO='/absolute/path/to/approved-track'
export MM_PRIMARY_CONTENT='/absolute/path/to/approved-package'
npm run build:primary
npm run primary:dry-run
```

`primary:dry-run` 会把包加入临时 Primary 产物，记录内容摘要、文件数和总字节数，并在上传前再次校验。不要把 `MM_PRIMARY_CONTENT` 指向 `private/`、原始照片目录或工作簿。候选包未获具体清单批准时只做本地试映，不上传和切流。批准时在包外记录摘要和目标。上传和切流时，将已批准的摘要设为本机环境变量 `MM_APPROVED_DIGEST`。变更后重新复核差异，不能自动以最新摘要覆盖授权。

**本地预览** · 在已忽略的 `.env.local` 中设 `CTM_CONTENT=personal`，运行 `npm run dev -- --host 127.0.0.1`。移除该设置并重启即可回到合成版。仅在合成版试听本机 MP3 可用 `CTM_LOCAL_TRACK` 指向仓库外的文件。

**发布** · 本地覆盖不会更新 Pages 或主站。Pages 只发布合成版，主站单曲由仓库外的 `MM_PRIMARY_AUDIO` 包指定，须另走[受保护的发布流程](../deploy/README.md#primary-runbook)。勿上传 `dist-personal`，客户端口令无法保护媒体直链。

### 合集提示和实况

分组可以添加可选的 `hoverLabel`（非空，最长 32 个 UTF-16 代码单元）。它用于指针、触屏与键盘提示，正式名称仍使用 `title`。图标可用 `microphone`、`burger`、`paw`、`rabbit`、`camera` 等已注册键。调整分组后重新检查每组恰有一个封面、原有媒体 ID 与手记关联不变，再重新生成包外审批和冻结记录。

受保护站只为当前符合自动播放条件的 Web Live 提前准备视频。重播沿用当前元素，切换、关闭或进入后台时释放。阅读模式、节省流量与减少动态偏好仍可手动播放。信纸与短手记使用自托管的霞鹜文楷 Regular 1.530。网页字体仅从公开 GB2312 字集、ASCII、通用标点和全角字符生成，许可随构建写入 `font-licenses.txt`。请勿用私人文案重新生成公开字体。
