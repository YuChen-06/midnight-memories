export function gate(method) {
  const nonce = crypto.randomUUID()
  return new Response(method === 'HEAD' ? null : `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#040b19">
<title>Midnight Memories · 冬夜来信</title>
<link rel="icon" href="data:,">
<style nonce="${nonce}">
* { box-sizing: border-box }
body {
  margin: 0; min-height: 100dvh; display: grid; place-items: center;
  padding: max(16px, env(safe-area-inset-top)) 14px max(16px, env(safe-area-inset-bottom));
  color: #f8eede; font: 15px/1.6 system-ui, sans-serif;
  background:
    radial-gradient(circle at 18% 22%, #aecbff91 .6px, transparent 1.3px) 0 0 / 93px 107px,
    radial-gradient(circle at 78% 16%, #f8d493 1px, #ffca7140 1.5px, transparent 5px) 0 0 / 263px 227px,
    radial-gradient(circle at 84% 75%, #ddecff95 1px, transparent 2px) 0 0 / 177px 193px,
    radial-gradient(ellipse at 50% 36%, #143154, #040b19 75%);
}
main { width: min(100%, 340px); min-width: 0; text-align: center }
small { font: 12px ui-monospace, monospace; color: #f5d29a; letter-spacing: .15em }
h1 { font: 400 clamp(29px, 8vw, 37px)/1.2 Georgia, serif; margin: 12px 0 20px }
label { color: #dae5f4; letter-spacing: .06em }
#digits {
  position: relative; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 5px; margin: 14px 0 6px; border-radius: 5px
}
input { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; font-size: 16px }
span { border-bottom: 1px solid #c1d3ed70; height: 44px; display: grid; place-items: center }
span.filled::after { content: ''; width: 9px; height: 9px; border-radius: 50%; background: #f5d29a }
output { display: block; min-height: 36px; text-align: left; color: #c7ddf5; font: 14px/2 ui-monospace, monospace }
output::before { content: '> '; color: #f5d29a }
output[data-error] { color: #ffc8b4 }
fieldset { border: none; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding: 0; margin: 0 }
button {
  font: 18px ui-monospace, monospace; color: inherit; background: #102540aa;
  border: 1px solid #c2d8fb35; border-radius: 13px; min-height: clamp(44px, 7dvh, 56px);
  cursor: pointer; touch-action: manipulation
}
button[aria-label] { font-size: 14px; color: #d1deee }
button[type=submit] { grid-column: 1 / -1; color: #ffdfa9; font-size: 16px; border-color: #eec98f7a }
button:enabled:is(:hover,:active) { background: #efd8af22; border-color: #f5d29a }
button:disabled { opacity: .55; cursor: default }
button:focus-visible, #digits:focus-within { outline: 2px solid #f5d29a; outline-offset: 2px }
@media (prefers-reduced-motion: no-preference) {
  main { animation: arrive .42s ease-out }
  @keyframes arrive { from { opacity: 0; transform: translateY(6px) } }
}
</style>
</head>
<body>
<main>
<small>✦ &nbsp; MIDNIGHT / 00:00</small>
<h1>Midnight Memories</h1>
<form method="post" autocomplete="off">
<label for="code">请输入六位数字，开启冬夜</label>
<div id="digits"><input id="code" type="password" inputmode="numeric" autocomplete="off" aria-describedby="message">
${'<span aria-hidden="true"></span>'.repeat(6)}</div>
<output id="message" aria-live="polite" aria-atomic="true">等待输入…</output>
<fieldset aria-label="数字键盘">
${Array.from({ length: 9 }, (_, index) => `<button type="button">${index + 1}</button>`).join('')}
<button type="button" aria-label="清空">清空</button>
<button type="button">0</button>
<button type="button" aria-label="退格">退格</button>
<button type="submit">进入</button>
</fieldset>
</form>
<noscript>请启用 JavaScript 继续。</noscript>
</main>
<script nonce="${nonce}">
const form = document.querySelector('form')
const input = document.querySelector('input')
const keypad = document.querySelector('fieldset')
const message = document.querySelector('output')
const cells = document.querySelectorAll('span')

function display(value, error) {
  input.value = value
  cells.forEach((cell, index) => cell.classList.toggle('filled', index < value.length))
  message.toggleAttribute('data-error', !!error)
  message.textContent = error || (value.length ? '已输入 ' + value.length + ' / 6 位' : '等待输入…')
}

function edit(key) {
  if (input.disabled) return
  if (key === 'Backspace') display(input.value.slice(0, -1))
  else if (key === 'Escape') display('')
  else if (input.value.length < 6) display(input.value + key)
}

keypad.addEventListener('click', event => {
  if (event.target.type !== 'button') return
  const key = event.target.textContent
  edit(key === '清空' ? 'Escape' : key === '退格' ? 'Backspace' : key)
})
document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
  if (event.key === 'Enter' && event.target.tagName !== 'BUTTON') {
    event.preventDefault()
    if (!event.repeat) form.requestSubmit()
  } else if (event.key === 'Escape' || event.key === 'Backspace' || /^[0-9]$/.test(event.key)) {
    event.preventDefault()
    if (!event.repeat || event.key === 'Backspace') edit(event.key)
  }
})
document.addEventListener('paste', event => {
  event.preventDefault()
  if (input.disabled) return
  const pasted = event.clipboardData.getData('text/plain').trim()
  if (/^[0-9]{6}$/.test(pasted)) display(pasted)
  else display('', '请粘贴六位数字。')
})
input.addEventListener('input', () => {
  if (/^[0-9]{0,6}$/.test(input.value)) display(input.value)
  else display('', '请输入六位数字。')
})

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (input.disabled) return
  const entry = input.value
  if (!/^[0-9]{6}$/.test(entry)) {
    message.textContent = '请先填满六位数字。'
    return
  }
  input.disabled = keypad.disabled = true
  display('')
  message.textContent = '正在确认…'
  let error = '暂时无法连接，请重试。'
  try {
    const response = await fetch('/api/unlock', {
      method: 'POST', body: entry, mode: 'same-origin', redirect: 'error', cache: 'no-store',
      signal: AbortSignal.timeout(15000)
    })
    if (response.status === 204) {
      message.textContent = '欢迎。'
      try { sessionStorage.removeItem('tree-arrived') } catch {}
      location.replace('/')
      return
    }
    if (response.status === 401) error = '数字不匹配，请再试一次。'
    if (response.status === 429) error = '请稍等一分钟再试。'
  } catch {}
  input.disabled = keypad.disabled = false
  display('', error)
  input.focus({ preventScroll: true })
})
</script>
</body>
</html>`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src data:; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'`,
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
  })
}
