import { gsap } from 'gsap'
import type { Manifest, MemoryGroup } from '../content/manifest'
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

export function start(manifest: Manifest) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const viewer = element<HTMLDialogElement>('#viewer')
  const guide = element<HTMLDialogElement>('#instructions')
  const toolbar = element('#collection')
  const nav = element('nav')
  const tip = element('#tip')
  const fallback = element('#fallback')
  const image = element<HTMLImageElement>('#photo')
  const pause = element('#motion')
  const fullscreen = element('#fullscreen')
  const canvas = element<HTMLCanvasElement>('canvas')
  const navigation = new Navigation(manifest)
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
  if (!scene) {
    fallback.hidden = false
    fallback.textContent = 'The 3D tree needs WebGL 2. You can still browse the memories below.'
    pause.hidden = true
    element('.hints').hidden = true
    element('#help').hidden = true
  }
  const groups = manifest.groups.map(group => {
    const button = document.createElement('button')
    setIcon(button, group.icon)
    button.append(group.title)
    button.setAttribute('aria-pressed', 'false')
    button.onclick = () => select(group)
    nav.append(button)
    return button
  })

  function select(group?: MemoryGroup) {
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
    if (!navigation.group && previous) groups[manifest.groups.indexOf(previous)].focus()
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
    navigation.help = true
    open(guide)
  }
  image.onerror = () => {
    image.hidden = true
    element('#unavailable').hidden = false
  }
  function openMemory(index: number) {
    if (dialogMotion?.reversed()) return
    const memory = navigation.openPhoto(index)
    image.hidden = false
    element('#unavailable').hidden = true
    image.src = memory.image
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
    finishIntro?.()
    dialogMotion?.kill()
    gsap.killTweensOf(image)
    viewer.close()
    guide.close()
    scene?.dispose()
    nav.replaceChildren()
    document.removeEventListener('fullscreenchange', syncFullscreen)
    document.removeEventListener('keydown', key)
    motion.removeEventListener('change', preference)
  }
}
