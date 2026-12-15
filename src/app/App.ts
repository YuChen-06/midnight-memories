import { gsap } from 'gsap'
import type { Manifest, MemoryGroup } from '../content/manifest'
import type { ExperienceConfig } from '../content/experience'
import { iconPath } from '../content/icons'
import { createScene, type PhotoFocus } from './SceneManager'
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
  let viewerMotion: gsap.core.Timeline | undefined
  let photoFocus: PhotoFocus | undefined
  const viewerCopy = element('#viewer-copy')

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
  function closeViewer() {
    if (!viewer.open) return
    if (viewer.dataset.viewerState === 'closing') return
    const finish = () => {
      viewerMotion?.kill()
      viewerMotion = undefined
      dialogMotion?.kill()
      dialogMotion = undefined
      gsap.killTweensOf([viewer, image, viewerCopy])
      gsap.set([viewer, image, viewerCopy], { clearProps: 'opacity,transform' })
      media?.abort()
      photoFocus?.release()
      photoFocus = undefined
      viewer.dataset.viewerState = 'closed'
      viewer.close()
      navigation.back()
      if (!scene) {
        navigation.back()
        navigation.settle()
      }
      scene?.setModal(false)
      returnFocus?.focus({ preventScroll: true })
    }
    if (motion.matches) {
      finish()
      return
    }
    viewer.dataset.viewerState = 'closing'
    viewerMotion?.kill()
    dialogMotion?.kill()
    const focus = photoFocus
    if (!focus) {
      viewer.dataset.viewerState = 'closing'
      viewerMotion?.kill()
      dialogMotion?.kill()
      viewerMotion = gsap.timeline({ onComplete: finish })
        .to(image, { opacity: 0, scale: .94, y: 10, duration: .24, ease: 'power2.in' }, 0)
        .to(viewerCopy, { opacity: 0, y: 14, duration: .18, ease: 'power2.in' }, 0)
        .to(viewer, { opacity: 0, y: 10, duration: .28, ease: 'power2.in' }, .08)
      return
    }
    const target = image.getBoundingClientRect()
    viewerMotion = gsap.timeline({
      paused: true,
      onUpdate: () => focus.update(1 - (viewerMotion?.progress() ?? 0)),
      onComplete: finish,
    }).to(image, {
      x: focus.left + focus.width / 2 - target.left - target.width / 2,
      y: focus.top + focus.height / 2 - target.top - target.height / 2,
      scale: Math.max(.08, Math.min(focus.width / Math.max(1, target.width), focus.height / Math.max(1, target.height))),
      rotation: focus.rotation,
      opacity: 0,
      duration: .34,
      ease: 'power2.in',
    }, 0).to(viewerCopy, {
      opacity: 0,
      y: 14,
      duration: .18,
      ease: 'power2.in',
    }, 0).to(viewer, {
      opacity: 0,
      y: 10,
      duration: .28,
      ease: 'power2.in',
    }, .08)
    viewerMotion.play()
  }
  function close(dialog: HTMLDialogElement) {
    if (dialog === viewer) {
      closeViewer()
      return
    }
    if (!dialog.open || dialogMotion?.reversed()) return
    const finish = () => {
      dialogMotion?.kill()
      dialogMotion = undefined
      gsap.killTweensOf(image)
      gsap.set([dialog, image], { clearProps: 'opacity,transform' })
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
    const firstOpen = !viewer.open
    photoFocus?.release()
    photoFocus = scene?.focusPhoto?.(memory)
    if (!firstOpen) photoFocus?.update(1)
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
    image.style.aspectRatio = '1'
    element('#unavailable').hidden = true
    image.onerror = loadVariant
    image.onload = () => {
      if (image.naturalWidth && image.naturalHeight) image.style.aspectRatio = `${image.naturalWidth} / ${image.naturalHeight}`
    }
    loadVariant()
    signal.addEventListener('abort', () => {
      full.onclick = image.onerror = image.onload = null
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
    if (firstOpen) {
      open(viewer)
      animateViewerOpen()
    } else if (!motion.matches) {
      viewerMotion?.kill()
      viewerMotion = gsap.timeline()
        .fromTo(image, { opacity: .2, x: 18, rotation: 2 }, {
          opacity: 1, x: 0, rotation: 0, duration: .32, ease: 'power2.out', overwrite: true,
        })
        .fromTo(viewerCopy, { opacity: 0, y: 10 }, {
          opacity: 1, y: 0, duration: .22, ease: 'power2.out', overwrite: true,
        }, .08)
      viewerCopy.dataset.entered = 'true'
    } else {
      viewerCopy.dataset.entered = 'true'
    }
  }
  function animateViewerOpen() {
    const focus = photoFocus
    viewer.dataset.viewerState = 'opening'
    if (!focus) {
      if (motion.matches) {
        viewerCopy.dataset.entered = 'true'
        viewer.dataset.viewerState = 'open'
        return
      }
      viewerMotion?.kill()
      viewerMotion = gsap.timeline({
        onComplete: () => {
          viewer.dataset.viewerState = 'open'
          viewerCopy.dataset.entered = 'true'
        },
      })
        .fromTo(image, { opacity: 0, scale: .94, y: 10 }, {
          opacity: 1, scale: 1, y: 0, duration: .34, ease: 'power2.out',
        })
        .fromTo(viewerCopy, { opacity: 0, y: 14 }, {
          opacity: 1, y: 0, duration: .28, ease: 'power2.out',
        }, .12)
      return
    }
    const target = image.getBoundingClientRect()
    const x = focus.left + focus.width / 2 - target.left - target.width / 2
    const y = focus.top + focus.height / 2 - target.top - target.height / 2
    const scale = Math.max(.08, Math.min(focus.width / Math.max(1, target.width), focus.height / Math.max(1, target.height)))
    if (motion.matches) {
      focus.update(1)
      viewerCopy.dataset.entered = 'true'
      viewer.dataset.viewerState = 'open'
      return
    }
    viewerMotion?.kill()
    viewerMotion = gsap.timeline({
      paused: true,
      onUpdate: () => focus.update(viewerMotion?.progress() ?? 0),
      onComplete: () => {
        viewer.dataset.viewerState = 'open'
        viewerCopy.dataset.entered = 'true'
      },
    }).fromTo(image, {
      x, y, scale, rotation: focus.rotation, opacity: 0,
    }, {
      x: 0, y: 0, scale: 1, rotation: 0, opacity: 1,
      duration: .48, ease: 'power3.out',
    }, 0).fromTo(viewerCopy, { opacity: 0, y: 14 }, {
      opacity: 1, y: 0, duration: .28, ease: 'power2.out',
    }, .16)
    viewerMotion.play()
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
      viewerMotion?.progress(viewerMotion.reversed() ? 0 : 1)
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
    viewerMotion?.kill()
    photoFocus?.release()
    photoFocus = undefined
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
