import { readFileSync, readdirSync } from 'node:fs'
import { iconPath } from '../src/content/icons.ts'
import { author } from '../src/content/author.ts'
import demo from '../src/content/demo.ts'
import { demoExperience } from '../src/content/experience.ts'

import type { PrimaryContent } from '../src/content/primary.ts'

// Only the release staging copy receives an approved package.
export function protectedReader(content: PrimaryContent) {
  const fonts = readdirSync('dist-primary/assets').filter(name => /^WenKai-[\w-]{8}\.woff2$/.test(name))
  if (fonts.length !== 1) throw new Error('Missing or ambiguous reader font')
  return reader(content, '/assets/' + fonts[0])
}

export function reader(content?: PrimaryContent, font?: string) {
  const notes = font ? readFileSync('src/styles/note.css', 'utf8').replace('./WenKai.woff2', font) : ''
  const album = content?.manifest ?? demo
  const letter = content?.letter ?? demoExperience.letter
  const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const heading = (group: typeof album.groups[number]) => {
    if (!content) return escape(group.title)
    const icon = `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${iconPath(group.icon)}"/></svg>`
    return icon + ' ' + escape(group.title) + (group.hoverLabel ? ` <small>${escape(group.hoverLabel)}</small>` : '')
  }
  return `<!doctype html><html lang="${escape(author.language)}"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; ${content ? "script-src 'self'; connect-src 'self'; font-src 'self';" : ''} style-src 'unsafe-inline'; base-uri 'none'">
<title>${escape(author.title)}</title>
${content ? '<script src="/reader-session.js" defer></script>' : ''}
<style>
body{background:#061526;color:#fff5df;font:16px/1.6 system-ui;margin:4vh auto;padding:0 18px;max-width:38rem}
a,summary{color:#ffdc9a}summary{cursor:pointer;padding:1em 0;border-top:1px solid #ffffff38}
p{white-space:pre-wrap}img{width:100%;height:auto}article{margin-bottom:3rem}h1,h2{font-family:Georgia,serif;font-weight:400}
${notes}</style>
<a href="./">重新尝试互动版</a><h1>${escape(author.title)}</h1>
${album.groups.map(group => `<details><summary>${heading(group)}</summary>${album.memories
    .filter(photo => photo.groupId === group.id)
    .map(photo => `<article><img loading="lazy" src=".${photo.image}" alt=""><h2>${escape(photo.title)}</h2>${photo.date ? `<time>${escape(photo.date)}</time>` : ''}${photo.note ? `<p${content ? ' class="memory-note"' : ''}>${escape(photo.note)}</p>` : ''}</article>`).join('')}</details>`).join('')}
<details><summary>${escape(author.copy.letterAction)}</summary>${content ? '' : '<h2>' + escape(letter.title) + '</h2>'}
${[content && letter.invitationDate, letter.greeting, letter.body, !content && letter.invitationDate, letter.invitationLocation, letter.closing, letter.signature]
    .map(line => line ? `<p>${escape(line)}</p>` : '').join('')}</details></html>`
}
