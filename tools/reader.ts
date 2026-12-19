import { author } from '../src/content/author.ts'
import demo from '../src/content/demo.ts'
import { demoExperience } from '../src/content/experience.ts'

// This document is only emitted for the reviewed synthetic builds.
export function reader() {
  const letter = demoExperience.letter
  const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return `<!doctype html><html lang="${escape(author.language)}"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'">
<title>冬夜 · 相册与邀请信</title>
<style>
body{background:#061526;color:#fff5df;font:16px/1.6 system-ui;margin:4vh auto;padding:0 18px;max-width:38rem}
a,summary{color:#ffdc9a}summary{cursor:pointer;padding:1em 0;border-top:1px solid #ffffff38}
img{width:100%;height:auto}article{margin-bottom:3rem}h1,h2{font-family:Georgia,serif;font-weight:400}
</style>
<a href="./">重新尝试互动版</a><h1>${escape(author.title)}</h1>
${demo.groups.map(group => `<details><summary>${escape(group.title)}</summary>${demo.memories
    .filter(photo => photo.groupId === group.id)
    .map(photo => `<article><img loading="lazy" src=".${photo.image}" alt=""><h2>${escape(photo.title)}</h2>${escape(photo.note ?? '')}</article>`).join('')}</details>`).join('')}
<details><summary>${escape(author.copy.letterAction)}</summary><h2>${escape(letter.title)}</h2>
${[letter.greeting, letter.body, letter.invitationDate, letter.invitationLocation, letter.closing, letter.signature]
    .map(line => `<p>${escape(line ?? '')}</p>`).join('')}</details></html>`
}
