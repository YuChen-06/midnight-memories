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
    date: '2025-12-24', thumbnail, image, note: '雪落在湖边。' }],
})
```

按展示顺序排列照片，使用唯一 ID 和真实日历日期。默认只挂首张，其他挂图加 `featured: true`。手记可留空，横竖图自动适配。Live Photo 增加 `type: 'live-photo'`、`photoSrc` 和 `videoSrc`，缺影片时省略 `videoSrc`，保留可显示的 `image`。批量换图见[媒体工具](ARCHITECTURE.md#personal-media-tooling)。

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

**本地预览** · 在已忽略的 `.env.local` 中设 `CTM_CONTENT=personal`，运行 `npm run dev -- --host 127.0.0.1`。移除该设置并重启即可回到合成版。仅在合成版试听本机 MP3 可用 `CTM_LOCAL_TRACK` 指向仓库外的文件。

**发布** · 本地覆盖不会更新 Pages 或主站。Pages 只发布合成版，主站单曲由仓库外的 `MM_PRIMARY_AUDIO` 包指定，须另走[受保护的发布流程](../deploy/README.md#primary-runbook)。勿上传 `dist-personal`，客户端口令无法保护媒体直链。
