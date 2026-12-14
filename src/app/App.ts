import { gsap } from 'gsap'
import type { Manifest, MemoryGroup } from '../content/manifest'
import type { ExperienceConfig } from '../content/experience'
import { iconPath } from '../content/icons'
import { createScene } from './SceneManager'
import { Navigation } from './Navigation'
import { playIntro } from './Intro'

function element<Type extends HTMLElement = HTMLElement>(selector: string) {
  return document.querySelector<Type>(selector)!
}

function setIcon(target: Element, name: string, label?: string) {
  target.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="${iconPath(name)}"/></svg>`
  if (label) target.setAttribute('aria-label', label)
}

export function start(manifest: Manifest, experience: ExperienceConfig) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const viewer = element<HTMLDialogElement>('#viewer')
  const guide = element<HTMLDialogElement>('#instructions')
  const toolbar = element('#collection')
  const nav = element('nav')
  const indexPanel = element('#index')
  const memories = element('#memories')
  const tip = element('#tip')
  const fallback = element('#fallback')
  const image = element<HTMLImageElement>('#photo')
  const full = element<HTMLButtonElement>('#full')
  let media: AbortController | undefined
  const pause = element('#motion')
  const fullscreen = element('#fullscreen')
  const canvas = element<HTMLCanvasElement>('canvas')
  const invitation = element<HTMLButtonElement>('#invitation')
  const navigation = new Navigation(manifest)
  let letterSession: AbortController | undefined
  let paused = motion.matches
  let returnFocus: HTMLElement | undefined
  let dialogMotion: gsap.core.Timeline | undefined

  document.querySelectorAll<HTMLElement>('[data-icon]').forEach(target => {
    setIcon(target, target.dataset.icon!)
  })
  const scene = createScene(canvas, manifest, {
    group: select,
    settled: () => navigation.settle(),
    memory: memory => openMemory(navigation.photos.indexOf(memory)),
    letter: experience.letter.enabled ? () => openLetter(canvas) : undefined,
    hover(title, event) {
      tip.hidden = !title
      if (title && event) {
        tip.textContent = title
        tip.style.transform = `translate(${event.clientX}px, ${event.clientY - 20}px) translate(-50%,-100%)`
      }
    },
    lost(lost) {
      fallback.hidden = !lost
      fallback.textContent = 'Restoring the winter sky…'
    },
  })
  const finishIntro = playIntro(scene, motion.matches)
  invitation.hidden = !experience.letter.enabled
  invitation.onclick = () => {
    indexPanel.hidePopover()
    openLetter(memories)
  }

  async function openLetter(trigger: HTMLElement) {
    if (!experience.letter.enabled || !navigation.openLetter()) return
    const session = letterSession = new AbortController()
    scene?.setModal(true)
    const finish = () => {
      if (session.signal.aborted) return
      session.abort()
      letterSession = undefined
      navigation.back()
      scene?.setModal(false)
      trigger.focus({ preventScroll: true })
    }
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish()
    }
    document.addEventListener('keydown', cancel, { signal: session.signal })
    try {
      const { showLetter } = await import('../features/letter/Letter')
      if (session.signal.aborted) return
      document.removeEventListener('keydown', cancel)
      showLetter(experience.letter, motion, session.signal, finish, scene?.focusLetter())
    } catch {
      if (session.signal.aborted) return
      finish()
      invitation.title = 'Invitation unavailable. Try again.'
    }
  }
  if (!scene) {
    fallback.hidden = false
    fallback.textContent = 'The 3D tree needs WebGL 2. Open Memories to browse the stories.'
    pause.hidden = true
    element('.hints').hidden = true
    element('#help').hidden = true
  }
  const groups = manifest.groups.map(group => {
    const button = document.createElement('button')
    setIcon(button, group.icon)
    button.append(group.title)
    button.setAttribute('aria-pressed', 'false')
    button.onclick = () => {
      indexPanel.hidePopover()
      memories.focus({ preventScroll: true })
      select(group)
    }
    nav.append(button)
    return button
  })

  function select(group?: MemoryGroup) {
    if (letterSession) return
    const previous = navigation.group
    if (group) navigation.toggle(group)
    else navigation.back()
    if (!scene) {
      navigation.settle()
      openMemory(0)
      return
    }
    groups.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(navigation.group === manifest.groups[index]))
    })
    toolbar.hidden = !navigation.group
    element('.hints').hidden = !!navigation.group
    if (!navigation.group && previous) memories.focus({ preventScroll: true })
    showPage()
  }

  function showPage(direction?: number) {
    if (direction && !navigation.turnPage(direction)) return
    const { group, photos, page, pageSize } = navigation
    scene?.showGroup(group, group ? navigation.pagePhotos : [])
    if (!group) return
    const total = Math.ceil(photos.length / pageSize)
    const label = total > 1 ? ` · ${page + 1} / ${total}` : ''
    element('#group-title').textContent = `${group.title} · ${photos.length} memories${label}`
    const previous = element('#page-prev')
    const next = element('#page-next')
    const focused = document.activeElement
    previous.hidden = page === 0
    next.hidden = page + 1 === total
    if ((focused === previous && previous.hidden) || (focused === next && next.hidden)) element('#open').focus()
  }
  element('#back').onclick = () => select()
  element('#page-prev').onclick = () => showPage(-1)
  element('#page-next').onclick = () => showPage(1)
  element('#open').onclick = () => openMemory(navigation.page * navigation.pageSize)

  function open(dialog: HTMLDialogElement) {
    returnFocus = document.activeElement instanceof HTMLButtonElement ? document.activeElement : canvas
    scene?.setModal(true)
    dialog.showModal()
    if (motion.matches) return
    dialogMotion = gsap.timeline().fromTo(dialog, { opacity: 0, y: 14 }, {
      opacity: 1, y: 0, duration: .38, ease: 'power2.out',
    })
  }
  function close(dialog: HTMLDialogElement) {
    if (!dialog.open || dialogMotion?.reversed()) return
    const finish = () => {
      dialogMotion?.kill()
      dialogMotion = undefined
      gsap.killTweensOf(image)
      gsap.set([dialog, image], { clearProps: 'opacity,transform' })
      if (dialog === viewer) media?.abort()
      dialog.close()
      navigation.back()
      if (!scene) {
        navigation.back()
        navigation.settle()
      }
      scene?.setModal(false)
      returnFocus?.focus({ preventScroll: true })
    }
    if (motion.matches || !dialogMotion?.time()) finish()
    else dialogMotion.eventCallback('onReverseComplete', finish).timeScale(1.65).reverse()
  }
  for (const dialog of [viewer, guide]) {
    dialog.oncancel = event => {
      event.preventDefault()
      close(dialog)
    }
    dialog.onclick = event => {
      if (event.target === dialog || (event.target as Element).closest('.close')) close(dialog)
    }
  }
  element('#help').onclick = () => {
    if (letterSession) return
    navigation.help = true
    open(guide)
  }
  function openMemory(index: number) {
    if (dialogMotion?.reversed()) return
    const memory = navigation.openPhoto(index)
    if (!memory) return
    media?.abort()
    media = new AbortController()
    const { signal } = media
    const still = memory.type === 'live-photo' ? memory.photoSrc : memory.image
    const variants = [...new Set([memory.medium ?? still, still, memory.image])]
    const original = memory.image
    full.hidden = variants[0] === original
    full.onclick = () => {
      full.hidden = true
      variants.splice(0, variants.length, original, image.src)
      loadVariant()
    }
    function loadVariant() {
      const source = variants.shift()
      if (source) {
        image.src = source
        if (source === original) full.hidden = true
      } else {
        image.hidden = full.hidden = true
        element('#unavailable').hidden = false
      }
    }
    image.hidden = false
    element('#unavailable').hidden = true
    image.onerror = loadVariant
    loadVariant()
    signal.addEventListener('abort', () => {
      full.onclick = image.onerror = null
      image.removeAttribute('src')
    }, { once: true })
    if (memory.type === 'live-photo') {
      import('../features/live-photo/LivePhotoPlayer').then(({ mountLivePhoto }) => {
        if (!signal.aborted) signal.addEventListener('abort', mountLivePhoto(element('#live'), memory), { once: true })
      }).catch(() => {
        if (!signal.aborted) image.alt = `${memory.title} (motion unavailable)`
      })
    }
    image.alt = memory.title
    element('#title').textContent = memory.title
    element('#note').textContent = memory.note
    const date = element<HTMLTimeElement>('time')
    date.dateTime = memory.date
    date.textContent = new Date(memory.date).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })
    element('#count').textContent = `${navigation.photo! + 1} / ${navigation.photos.length}`
    if (!viewer.open) open(viewer)
    else if (!motion.matches) gsap.fromTo(image, { opacity: .25 }, { opacity: 1, duration: .32, overwrite: true })
  }
  element('#previous').onclick = () => openMemory(navigation.photo! - 1)
  element('#next').onclick = () => openMemory(navigation.photo! + 1)
  function key(event: KeyboardEvent) {
    if (letterSession || indexPanel.matches(':popover-open')) return
    if (navigation.state === 'memory-detail') {
      if (event.key === 'ArrowLeft') openMemory(navigation.photo! - 1)
      if (event.key === 'ArrowRight') openMemory(navigation.photo! + 1)
    } else if (navigation.state !== 'help' && navigation.group && event.key === 'Escape') select()
  }
  function setMotion(stop: boolean) {
    paused = stop
    if (motion.matches) {
      finishIntro?.()
      dialogMotion?.progress(dialogMotion.reversed() ? 0 : 1)
    }
    scene?.setMotion(stop, motion.matches)
    setIcon(pause, stop ? 'play' : 'pause', stop ? 'Resume motion' : 'Pause motion')
  }
  const preference = () => setMotion(motion.matches)
  preference()
  pause.onclick = () => setMotion(!paused)
  function syncFullscreen() {
    const full = !!document.fullscreenElement
    setIcon(fullscreen, full ? 'shrink' : 'expand', full ? 'Exit fullscreen' : 'Enter fullscreen')
  }
  fullscreen.hidden = !document.fullscreenEnabled
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      fullscreen.hidden = true
    }
  }
  document.addEventListener('fullscreenchange', syncFullscreen)
  document.addEventListener('keydown', key)
  motion.addEventListener('change', preference)
  return () => {
    media?.abort()
    letterSession?.abort()
    invitation.onclick = null
    invitation.hidden = true
    finishIntro?.()
    dialogMotion?.kill()
    gsap.killTweensOf(image)
    viewer.close()
    guide.close()
    indexPanel.hidePopover()
    scene?.dispose()
    nav.replaceChildren()
    document.removeEventListener('fullscreenchange', syncFullscreen)
    document.removeEventListener('keydown', key)
    motion.removeEventListener('change', preference)
  }
}
