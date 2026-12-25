import { author } from '../content/author'
import { mountLenses } from '../styles/lens'
import { gsap } from 'gsap'
import type { Manifest, MemoryGroup } from '../content/manifest'
import type { ExperienceConfig } from '../content/experience'
import { iconPath } from '../content/icons'
import { createScene, type PhotoFocus } from './SceneManager'
import { recentPhotos } from './RecentPhotos'
import { Navigation } from './Navigation'
import { playIntro } from './Intro'
import { mountMovie, moviePolicy } from '../features/live-photo/Movie'
import { prepareLiveAutoplay } from '../features/live-photo/autoplay'
import { mountHandControl } from '../features/hand-control/toggle'

function element<Type extends HTMLElement = HTMLElement>(selector: string) {
  return document.querySelector<Type>(selector)!
}

function setIcon(target: Element, name: string, label?: string) {
  target.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="${iconPath(name)}"/></svg>`
  if (label) target.setAttribute('aria-label', label)
}

export function start(manifest: Manifest, experience: ExperienceConfig) {
  let removeLenses: (() => void) | undefined
  const setupLenses = requestAnimationFrame(() => { removeLenses = mountLenses() })
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const main = element('main')
  const viewer = element<HTMLDialogElement>('#viewer')
  const guide = element<HTMLDialogElement>('#instructions')
  const toolbar = element('#collection')
  const nav = element('nav')
  const indexPanel = element('#index')
  const jump = element('#jump')
  jump.after(indexPanel)
  document.documentElement.lang = author.language
  document.documentElement.style.setProperty('--gold', author.accent)
  document.title = element('.brand h1').textContent = author.title
  element('#letter-hint').hidden = !experience.letter.enabled
  element('#letter-hint').textContent = '点信封' + author.copy.letterAction
  const tip = element('#tip')
  function hint(text?: string, x = 0, y = 0) {
    tip.hidden = !text
    if (!text) return
    if (tip.textContent !== text) tip.textContent = text
    const left = Math.max(12, Math.min(innerWidth - tip.offsetWidth - 12, x - tip.offsetWidth / 2))
    const top = y < tip.offsetHeight + 12 ? y + 66 : y - tip.offsetHeight
    tip.style.transform = `translate(${left}px, ${Math.min(top, innerHeight - tip.offsetHeight - 8)}px)`
  }
  function hintFor(button: HTMLElement, text: string) {
    const show = () => {
      const box = button.getBoundingClientRect()
      hint(text, box.left + box.width / 2, box.top - 8)
    }
    button.onpointerenter = e => { if (e.pointerType !== 'touch') show() }
    button.onpointerdown = e => { if (e.pointerType === 'touch') show() }
    button.onpointerup = button.onpointercancel = () => hint()
    button.onfocus = () => { if (button.matches(':focus-visible')) show() }
    button.onblur = button.onpointerleave = () => hint()
  }
  const fallback = element('#fallback')
  let mounted = element<HTMLImageElement>('#photo')
  const recent = import.meta.env.MODE === 'primary'
    ? recentPhotos(((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4) : undefined
  if (recent) document.addEventListener('visibilitychange', recent.expire)
  let leftAt: number | undefined
  const full = element<HTMLButtonElement>('#full')
  let media: AbortController | undefined
  let live: AbortController | undefined
  let cancelAutoplay: (() => void) | undefined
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
  let introDone = false
  let rendered = false
  const focusProgress = { value: 0 }
  const viewerCopy = element('#viewer-copy')
  const print = element('.print')
  main.dataset.sceneState = 'booting'
  main.dataset.firstFrame = 'false'
  delete main.dataset.renderer

  document.querySelectorAll<HTMLElement>('[data-icon]').forEach(target => {
    setIcon(target, target.dataset.icon!)
  })
  let scene = createScene(canvas, manifest, {
    group: select,
    page: showPage,
    paged: () => !!navigation.group && navigation.photos.length > navigation.pageSize,
    blank: () => { if (navigation.group) select() },
    settled: () => navigation.settle(),
    memory: memory => {
      canvas.focus({ preventScroll: true })
      openMemory(navigation.photos.indexOf(memory))
    },
    letter: experience.letter.enabled ? () => openLetter(canvas) : undefined,
    hover: hint,
    lost() {
      enterReading('lost')
    },
    firstFrame() {
      rendered = true
      main.dataset.firstFrame = 'true'
      if (!fallback.hidden) showIndex(false)
      main.dataset.renderer = 'webgl'
      main.dataset.sceneState = introDone ? 'interactive' : 'first-frame'
      main.inert = !introDone
    },
    failed() {
      enterReading('reading')
      disposeHands?.()
      disposeHands = undefined
      const failed = scene
      scene = undefined
      failed?.dispose()
    },
    collectionBottom: () => toolbar.getBoundingClientRect().top,
  })
  const finishIntro = playIntro(scene, motion.matches, () => {
    introDone = true
    if (rendered) main.dataset.sceneState = 'interactive'
    else if (scene && fallback.hidden) main.inert = true
  })
  let disposeHands = scene && !experience.privateBuild ? mountHandControl(scene.action) : undefined
  function enterReading(state: 'lost' | 'reading') {
    cancelAutoplay?.()
    rendered = false
    main.dataset.firstFrame = 'false'
    main.dataset.sceneState = state
    showIndex(true)
    finishIntro?.()
    main.inert = false
    if (!document.querySelector('dialog[open]') && !fallback.contains(document.activeElement)) {
      focusIndex()
    }
  }
  const toolbarObserver = new ResizeObserver(() => scene?.fitCollection())
  toolbarObserver.observe(toolbar)
  element('#hand-hint').hidden = !disposeHands
  function showIndex(visible: boolean) {
    const logout = document.getElementById('logout')
    if (logout) (visible ? indexPanel : element('.guide-copy')).append(logout)
    const focusWasInFallback = fallback.contains(document.activeElement)
    dismissIndex()
    fallback.hidden = !visible
    jump.hidden = visible
    canvas.hidden = visible
    main.classList.toggle('reading-mode', visible)
    canvas.style.removeProperty('visibility')
    main.dataset.renderer = visible ? 'fallback' : 'webgl'
    if (visible) {
      indexPanel.removeAttribute('popover')
      fallback.append(indexPanel)
    } else {
      indexPanel.setAttribute('popover', 'auto')
      jump.after(indexPanel)
      if (focusWasInFallback) jump.focus({ preventScroll: true })
    }
  }
  function focusIndex() {
    const button = nav.querySelector<HTMLElement>('[aria-pressed="true"]') ?? nav.querySelector('button')
    button?.focus()
  }
  function restoreFocus(trigger?: HTMLElement) {
    if (!fallback.hidden) {
      if (trigger && fallback.contains(trigger)) trigger.focus()
      else focusIndex()
    } else {
      const target = trigger && !fallback.contains(trigger) && !indexPanel.contains(trigger) ? trigger : jump
      target.focus({ preventScroll: true })
    }
  }
  function dismissIndex() {
    if (indexPanel.matches(':popover-open')) indexPanel.hidePopover()
  }
  invitation.lastChild!.textContent = author.copy.letterAction
  invitation.hidden = !experience.letter.enabled
  invitation.onclick = () => {
    dismissIndex()
    openLetter(jump.hidden ? invitation : jump)
  }

  async function openLetter(trigger: HTMLElement) {
    if (!experience.letter.enabled || !navigation.openLetter()) return
    hint()
    const session = letterSession = new AbortController()
    scene?.setModal(true)
    const finish = () => {
      if (session.signal.aborted) return
      session.abort()
      letterSession = undefined
      navigation.back()
      scene?.setModal(false)
      restoreFocus(trigger)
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
      invitation.title = '信件暂时打不开，请重试。'
    }
  }
  const groups = manifest.groups.map(group => {
    const button = document.createElement('button')
    setIcon(button, group.icon)
    button.append(group.title)
    if (group.hoverLabel) {
      hintFor(button, group.hoverLabel)
      button.setAttribute('aria-description', group.hoverLabel)
    }
    button.setAttribute('aria-pressed', 'false')
    button.onclick = () => {
      dismissIndex()
      if (jump.hidden) button.focus()
      else jump.focus({ preventScroll: true })
      select(group)
    }
    nav.append(button)
    return button
  })
  fallback.querySelectorAll<HTMLButtonElement>('[data-fallback-group]').forEach(button => {
    const index = Number(button.dataset.fallbackGroup)
    const group = manifest.groups[index]
    button.hidden = !group
    if (!group) return
    hintFor(button, group.hoverLabel ?? group.title)
    if (group.hoverLabel) button.setAttribute('aria-description', group.hoverLabel)
    button.setAttribute('aria-label', `打开${group.title}相册`)
    button.onclick = () => {
      button.focus()
      select(group)
    }
  })
  const letterHotspot = fallback.querySelector<HTMLButtonElement>('[data-fallback-letter]')
  if (letterHotspot) {
    letterHotspot.setAttribute('aria-label', author.copy.letterAction)
    hintFor(letterHotspot, author.copy.letterHint)
    letterHotspot.hidden = !experience.letter.enabled
    letterHotspot.onclick = () => openLetter(letterHotspot)
  }
  if (!scene) enterReading('reading')

  function select(group?: MemoryGroup) {
    if (letterSession) return
    const previous = navigation.group
    if (group) {
      if (fallback.hidden || group !== previous) navigation.toggle(group)
    } else navigation.back()
    if (!scene) {
      navigation.settle()
      if (group) openMemory(0)
      return
    }
    groups.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(navigation.group === manifest.groups[index]))
    })
    toolbar.hidden = !navigation.group
    element('.hints').hidden = !!navigation.group
    if (fallback.hidden && !navigation.group && previous) canvas.focus({ preventScroll: true })
    showPage()
    if (!fallback.hidden && navigation.group) openMemory(0)
  }

  let hinted = false
  function showPage(direction?: number, instant = false) {
    if (direction && !navigation.turnPage(direction)) return false
    const { group, photos, page, pageSize } = navigation
    scene?.showGroup(group, group ? navigation.pagePhotos : [], instant, direction)
    if (!group) return false
    const total = Math.ceil(photos.length / pageSize)
    const label = document.createElement('span')
    label.textContent = `共 ${photos.length} 项` + (total > 1 ? ` · 第 ${page + 1}/${total} 页` : '')
    element('#group-title').replaceChildren(group.title, label)
    const previous = element('#page-prev')
    const next = element('#page-next')
    const focused = document.activeElement
    previous.hidden = page === 0
    next.hidden = page + 1 >= total
    const hint = element('#page-hint')
    hint.hidden = hinted || total < 2 || page !== 0 || motion.matches
    if (!hint.hidden) hinted = true
    if ((focused === previous && previous.hidden) || (focused === next && next.hidden)) element('#open').focus()
    return true
  }
  element('#back').onclick = () => select()
  element('#page-prev').onclick = () => showPage(-1)
  element('#page-next').onclick = () => showPage(1)
  element('#open').onclick = () => openMemory(navigation.page * navigation.pageSize)

  function open(dialog: HTMLDialogElement) {
    hint()
    returnFocus = document.activeElement instanceof HTMLButtonElement ? document.activeElement : canvas
    scene?.setModal(true)
    dialog.showModal()
    if (motion.matches || dialog === viewer) return
    const trigger = element('#help').getBoundingClientRect()
    const panel = dialog.getBoundingClientRect()
    dialog.style.transformOrigin = `${trigger.left + trigger.width / 2 - panel.left}px ${trigger.top + trigger.height / 2 - panel.top}px`
    dialogMotion = gsap.timeline().fromTo(dialog, { opacity: 0, scale: .94 }, {
      opacity: 1, scale: 1, duration: .26, ease: 'power2.out',
    })
  }
  function cardTransform() {
    if (!photoFocus) return { opacity: 0, y: 10, scale: .94 }
    const { center, width, height, rotation } = photoFocus.project()
    const target = print.getBoundingClientRect()
    return {
      x: center.x - target.left - target.width / 2 + Number(gsap.getProperty(print, 'x')),
      y: center.y - target.top - target.height / 2 + Number(gsap.getProperty(print, 'y')),
      scale: Math.min(width / print.offsetWidth, height / print.offsetHeight),
      rotation, opacity: 1,
    }
  }
  function close(dialog: HTMLDialogElement) {
    if (!dialog.open || dialogMotion?.reversed() || viewer.dataset.viewerState === 'closing') return
    const finish = () => {
      dialogMotion?.kill()
      dialogMotion = undefined
      if (dialog === viewer) {
        viewerMotion?.kill()
        viewerMotion = undefined
        photoFocus?.release()
        photoFocus = undefined
        media?.abort()
        viewer.dataset.viewerState = 'closed'
        gsap.set([print, viewerCopy], { clearProps: 'opacity,transform' })
      }
      gsap.set(dialog, { clearProps: 'opacity,transform' })
      dialog.close()
      navigation.back()
      if (!scene) {
        navigation.back()
        navigation.settle()
      }
      scene?.setModal(false)
      restoreFocus(returnFocus)
    }
    if (motion.matches) return finish()
    if (dialog === viewer) {
      leftAt = performance.now()
      live?.abort()
      viewer.dataset.viewerState = 'closing'
      viewerMotion?.kill()
      const start = Object.fromEntries(['x', 'y', 'scale', 'rotation', 'opacity'].map(key =>
        [key, Number(gsap.getProperty(print, key))]))
      const flight = { progress: 0 }
      const zoom = focusProgress.value
      viewerMotion = gsap.timeline({ onComplete: finish })
        .to(flight, { progress: 1, duration: .4, ease: 'power2.inOut', onUpdate: () => {
          focusProgress.value = zoom * (1 - flight.progress)
          photoFocus?.update(focusProgress.value)
          const target = cardTransform()
          gsap.set(print, {
            x: gsap.utils.interpolate(start.x, target.x ?? 0, flight.progress),
            y: gsap.utils.interpolate(start.y, target.y, flight.progress),
            scale: gsap.utils.interpolate(start.scale, target.scale, flight.progress),
            rotation: gsap.utils.interpolate(start.rotation, target.rotation ?? 0, flight.progress),
            opacity: gsap.utils.interpolate(start.opacity, target.opacity, flight.progress),
          })
        } }, 0)
        .to(viewerCopy, { opacity: 0, y: 10, duration: .14 }, 0)
    } else if (dialogMotion?.time()) dialogMotion.eventCallback('onReverseComplete', finish).timeScale(1.65).reverse()
    else finish()
  }
  for (const dialog of [viewer, guide]) {
    dialog.oncancel = event => {
      event.preventDefault()
      close(dialog)
    }
    dialog.onclick = event => {
      if ((event.target as Element).closest('.close')) close(dialog)
    }
    const backdrop = (event: PointerEvent) => {
      if (event.target !== dialog) return false
      if (dialog !== guide) return true
      const box = dialog.getBoundingClientRect()
      return event.clientX < box.left || event.clientX >= box.right || event.clientY < box.top || event.clientY >= box.bottom
    }
    dialog.onpointerdown = event => {
      dialog.onpointerup = null
      if (!backdrop(event) || !event.isPrimary || event.button !== 0) return
      dialog.onpointerup = end => {
        dialog.onpointerup = null
        if (backdrop(end) && event.pointerId === end.pointerId &&
          Math.hypot(end.clientX - event.clientX, end.clientY - event.clientY) < 6) close(dialog)
      }
    }
    dialog.onpointercancel = () => { dialog.onpointerup = null }
  }
  element('#help').onclick = () => {
    if (letterSession) return
    element('#help').focus({ preventScroll: true })
    navigation.help = true
    open(guide)
  }
  function openMemory(index: number, selected = true) {
    if (viewer.dataset.viewerState === 'closing') return
    const direction = index < (navigation.photo ?? 0) ? -1 : 1
    const previousPage = navigation.page
    const memory = navigation.openPhoto(index)
    if (!memory) return
    const firstOpen = !viewer.open
    photoFocus?.release()
    if (previousPage !== navigation.page && scene) showPage(undefined, true)
    photoFocus = scene?.focusPhoto(memory)
    if (firstOpen || motion.matches) focusProgress.value = 0
    else photoFocus?.update(focusProgress.value)
    media?.abort()
    leftAt = undefined
    const cached = recent?.take(memory.image)
    const image = cached ?? new Image()
    if (!cached) image.crossOrigin = 'anonymous'
    image.id = 'photo'
    mounted.replaceWith(image)
    mounted = image
    let decoded = !!cached
    media = new AbortController()
    const { signal } = media
    const playback = live = new AbortController()
    signal.addEventListener('abort', () => playback.abort(), { once: true })
    const primary = import.meta.env.MODE === 'primary'
    const autoplay = primary && memory.type === 'live-photo' ? prepareLiveAutoplay(playback.signal, () =>
      main.dataset.sceneState === 'interactive' && !motion.matches && !paused &&
      navigation.photos[navigation.photo!] === memory) : undefined
    cancelAutoplay = autoplay?.cancel
    const still = memory.type === 'live-photo' ? memory.photoSrc : memory.image
    const variants = [...new Set([memory.image, memory.medium ?? still])]
    const original = memory.image
    full.hidden = true
    full.onclick = null
    function offerRetry() {
      full.hidden = false
      full.textContent = '重试高清'
      full.onclick = () => openMemory(index, false)
    }
    function loadVariant() {
      const source = variants.shift()
      if (source) {
        image.src = source
        if (source === original) full.hidden = true
      } else {
        autoplay?.cancel()
        image.hidden = true
        offerRetry()
        if (thumbnail) return
        element('#unavailable').hidden = false
      }
    }
    image.hidden = false
    const thumbnail = cached ? undefined : photoFocus?.thumbnail ?? scene?.preview(memory)
    // The protected manifest is the single source of truth for the frame. Set it
    // before any image or video can decode, so a high-quality handoff never
    // resizes the dialog or the flight target.
    const manifestRatio = memory.aspectRatio && Number.isFinite(memory.aspectRatio)
      ? memory.aspectRatio : 1
    print.style.setProperty('--media-ratio', String(manifestRatio))
    if (thumbnail) {
      thumbnail.alt = ''
      print.prepend(thumbnail)
      if (thumbnail.complete && thumbnail.naturalWidth) autoplay?.stillVisible()
      image.style.opacity = '0'
    }
    element('#unavailable').hidden = true
    image.onerror = loadVariant
    image.onload = () => {
      if (signal.aborted) return
      image.onload = null
      const reveal = () => {
        if (signal.aborted) return
        if (image.getAttribute('src') !== original) offerRetry()
        image.style.opacity = '1'
        thumbnail?.remove()
        if (!image.hidden && image.naturalWidth) autoplay?.stillVisible()
      }
      const handoff = async () => {
        try {
          await image.decode()
          decoded = image.getAttribute('src') === original
        } catch { /* a loaded frame remains a valid fallback */ }
        // The print is already moving. Swap both layers in the same frame.
        reveal()
      }
      void handoff()
    }
    if (cached) autoplay?.stillVisible()
    else loadVariant()
    signal.addEventListener('abort', () => {
      full.onclick = image.onerror = image.onload = null
      thumbnail?.remove()
      image.style.removeProperty('opacity')
      if (recent && decoded) {
        mounted = new Image()
        mounted.id = 'photo'
        image.replaceWith(mounted)
        recent.keep(original, image, leftAt)
      } else image.removeAttribute('src')
      print.style.removeProperty('--media-ratio')
    }, { once: true })
    const policy = moviePolicy(memory.type, import.meta.env.MODE === 'pages' ? 'demo' : import.meta.env.MODE, selected, paused || motion.matches,
      !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)
    const movie = memory.type === 'motion-video' && policy !== 'legacy'
    if (!movie && memory.type !== 'image') {
      import('../features/live-photo/LivePhotoPlayer').then(({ mountLivePhoto }) => {
        if (playback.signal.aborted) return
        const dispose = mountLivePhoto(element('#live'), memory, { primary, autoplay })
        playback.signal.addEventListener('abort', dispose, { once: true })
      }).catch(() => {
        if (!signal.aborted) image.alt = `${memory.title || '照片'} (motion unavailable)`
      })
    }
    const group = manifest.groups.find(item => item.id === memory.groupId)
    image.alt = memory.title || group?.title || '照片'
    const groupLabel = element('#viewer-group')
    groupLabel.replaceChildren()
    if (group) {
      setIcon(groupLabel, group.icon)
      groupLabel.append(group.title)
    }
    groupLabel.hidden = !group?.title
    const title = element('#title')
    title.textContent = memory.title
    title.hidden = !memory.title.trim()
    const note = element('#note')
    note.textContent = memory.note
    note.hidden = !memory.note.trim()
    viewerCopy.scrollTop = 0
    const date = element<HTMLTimeElement>('time')
    if (memory.date) {
      date.hidden = false
      date.dateTime = memory.date
      date.textContent = new Date(memory.date).toLocaleDateString(author.language, { dateStyle: 'long', timeZone: 'UTC' })
    } else {
      date.hidden = true
      date.removeAttribute('datetime')
      date.textContent = ''
    }
    element('#count').textContent = `${navigation.photo! + 1} / ${navigation.photos.length}`
    const reading = !fallback.hidden && !!navigation.group && navigation.photos.length > navigation.pageSize
    element('#read-prev').hidden = !reading || !navigation.page
    element('#read-next').hidden = !reading || (navigation.page + 1) * navigation.pageSize >= navigation.photos.length
    if (firstOpen) open(viewer)
    viewerMotion?.kill()
    const finish = () => {
      if (signal.aborted) return
      viewer.dataset.viewerState = 'open'
      viewerCopy.dataset.entered = 'true'
      autoplay?.animationFinished()
    }
    if (movie) {
      gsap.set(print, { opacity: 1, scale: 1, x: 0, y: 0, rotation: -.7 })
      mountMovie(element('#live'), memory, policy === 'auto', playback.signal)
    }
    if (motion.matches) return finish()
    viewer.dataset.viewerState = firstOpen ? 'opening' : 'switching'
    delete viewerCopy.dataset.entered
    const start = movie ? { opacity: 1, scale: .96, y: 6 } : firstOpen ? cardTransform() : { opacity: .25, x: direction * 30, rotation: direction * 3 }
    viewerMotion = gsap.timeline({ onComplete: finish })
      .fromTo(print, start, {
        x: 0, y: 0, scale: 1, rotation: -.7, opacity: 1,
        duration: firstOpen ? .55 : .32, ease: 'power2.inOut',
      }, 0)
      .to(focusProgress, { value: 1, duration: firstOpen ? .45 : .1, onUpdate: () => photoFocus?.update(focusProgress.value) }, 0)
      .fromTo(viewerCopy, { opacity: 0, y: 5 }, {
        opacity: 1, y: 0, duration: .19, ease: 'power2.out',
      }, firstOpen ? .27 : .1)
  }
  element('#read-prev').onclick = () => openMemory((navigation.page - 1) * navigation.pageSize)
  element('#read-next').onclick = () => openMemory((navigation.page + 1) * navigation.pageSize)
  element('#previous').onclick = () => openMemory(navigation.photo! - 1)
  element('#next').onclick = () => openMemory(navigation.photo! + 1)
  function key(event: KeyboardEvent) {
    if (letterSession || indexPanel.matches(':popover-open') || event.target instanceof HTMLInputElement) return
    if (navigation.state === 'memory-detail') {
      if (event.key === 'ArrowLeft') openMemory(navigation.photo! - 1)
      if (event.key === 'ArrowRight') openMemory(navigation.photo! + 1)
    } else if (navigation.group && navigation.state !== 'help' && !event.repeat && !event.altKey && !event.metaKey &&
        !event.ctrlKey && ['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'].includes(event.key)) {
      if (showPage(['ArrowLeft', 'PageUp'].includes(event.key) ? -1 : 1)) event.preventDefault()
    } else if (navigation.state !== 'help' && navigation.group && event.key === 'Escape') select()
  }
  function setMotion(stop: boolean) {
    paused = stop
    if (stop) cancelAutoplay?.()
    if (motion.matches) {
      finishIntro?.()
      dialogMotion?.progress(dialogMotion.reversed() ? 0 : 1)
      viewerMotion?.progress(viewerMotion.reversed() ? 0 : 1)
    }
    scene?.setMotion(stop, motion.matches)
    setIcon(pause, stop ? 'play' : 'pause', stop ? '继续动效' : '暂停动效')
  }
  const preference = () => setMotion(motion.matches)
  preference()
  pause.onclick = () => setMotion(!paused)
  function syncFullscreen() {
    const full = !!document.fullscreenElement
    setIcon(fullscreen, full ? 'shrink' : 'expand', full ? '退出全屏' : '进入全屏')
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
    cancelAnimationFrame(setupLenses)
    removeLenses?.()
    media?.abort()
    letterSession?.abort()
    disposeHands?.()
    fallback.querySelectorAll<HTMLButtonElement>('[data-fallback-group], [data-fallback-letter]').forEach(button => {
      button.onpointerdown = button.onpointerup = button.onpointercancel = null
      button.onclick = button.onpointerenter = button.onpointerleave = button.onfocus = button.onblur = null
    })
    invitation.onclick = null
    invitation.hidden = true
    finishIntro?.()
    dialogMotion?.kill()
    viewerMotion?.kill()
    photoFocus?.release()
    photoFocus = undefined
    if (recent) {
      document.removeEventListener('visibilitychange', recent.expire)
      recent.clear()
    }
    viewer.close()
    guide.close()
    dismissIndex()
    showIndex(false)
    toolbarObserver.disconnect()
    scene?.dispose()
    nav.replaceChildren()
    document.removeEventListener('fullscreenchange', syncFullscreen)
    document.removeEventListener('keydown', key)
    motion.removeEventListener('change', preference)
  }
}
