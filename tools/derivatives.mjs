export function validateWebP(bytes) {
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP' ||
      bytes.readUInt32LE(4) + 8 !== bytes.length) throw new Error('Invalid WebP output')
  let image = false
  for (let offset = 12; offset < bytes.length;) {
    const chunk = bytes.toString('latin1', offset, offset + 4)
    if (!['VP8 ', 'VP8L', 'VP8X', 'ALPH'].includes(chunk)) throw new Error('Unexpected metadata in WebP')
    if (chunk === 'VP8 ' || chunk === 'VP8L') image = true
    const size = bytes.readUInt32LE(offset + 4)
    offset += 8 + size + (size % 2)
    if (offset > bytes.length || !size) throw new Error('Invalid WebP chunk')
  }
  if (!image) throw new Error('Missing WebP image')
}

export function validateMovie({ streams, chapters, format }, audio) {
  if (audio === undefined) audio = streams.length === 2
  const [video, sound] = streams
  if (chapters.length || streams.length !== (audio ? 2 : 1) ||
      video.codec_name !== 'h264' || !['yuv420p', 'yuvj420p'].includes(video.pix_fmt) || video.disposition?.attached_pic ||
      (audio && sound.codec_name !== 'aac')) throw new Error('Unexpected MP4 tracks')
  for (const { tags } of [format, ...streams]) {
    for (const [key, value] of Object.entries(tags ?? {})) {
      if (['major_brand', 'minor_version', 'compatible_brands', 'vendor_id', 'encoder'].includes(key)) continue
      if (key === 'language' && value === 'und') continue
      if (key === 'handler_name' && ['VideoHandler', 'SoundHandler'].includes(value)) continue
      throw new Error('Unexpected metadata in MP4')
    }
  }
}
