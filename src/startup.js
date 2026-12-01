import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'

gsap.registerPlugin(Flip)

export function awaken() {
  const loader = document.querySelector('#startup')
  const app = document.querySelector('#app')
  const panel = loader.querySelector('.startup__panel')
  const logo = panel.querySelector('img')
  const button = loader.querySelector('#startup-enter')
  const status = loader.querySelector('#startup-status')
  const value = loader.querySelector('#startup-value')
  const cells = panel.querySelectorAll('.startup__track b')
  const intro = app.querySelector('.intro')
  if (intro) intro.dataset.cinematic = ''
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let entering = false
  let flight
  let transition
  let watchdog
  let context

  loader.querySelector('#startup-retry').hidden = true
  value.hidden = false
  status.textContent = 'Carregando'

  function finish() {
    if (!loader.isConnected) return
    clearTimeout(watchdog)
    boot.kill()
    motion.removeEventListener('change', adapt)
    window.removeEventListener('resize', finish)
    flight?.remove()
    context?.revert()
    loader.remove()
    app.inert = false
    app.querySelector('.intro__title')?.focus({ preventScroll: true })
  }

  function enter() {
    if (entering || button.disabled) return
    entering = true
    clearTimeout(watchdog)
    watchdog = setTimeout(finish, 1800)
    document.removeEventListener('keydown', shortcut)
    loader.inert = true
    boot.progress(1)
    if (motion.matches) return finish()

    const frame = app.querySelector('.intro__frame')
    const destination = app.querySelector('.bar__brand img')
    if (!frame || !destination) return finish()
    const bounds = logo.getBoundingClientRect()
    flight = logo.cloneNode()
    loader.append(flight)
    context = gsap.context(() => {})
    context.add(() => {
      gsap.set(flight, { position: 'fixed', left: bounds.left, top: bounds.top,
        width: bounds.width, height: bounds.height, pointerEvents: 'none' })
      gsap.set([logo, destination], { visibility: 'hidden' })
      const fit = (from, to) => Flip.fit(from, to, { scale: true, getVars: true })
      const cut = { clipPath: 'inset(0 100% 0 0)' }
      const open = { clipPath: 'inset(0% 0% 0% 0%)' }
      transition = gsap.timeline({ defaults: { ease: 'power3.out' }, onComplete: finish })
        .to(button, { scaleX: .98, opacity: 0, duration: .14 }, 0)
        .to('.startup__brand strong, .startup__status', { opacity: 0, stagger: .035, duration: .15 }, .02)
        .to('.startup__track', { scaleY: .15, scaleX: 1.08, duration: .17 }, 0)
        .to('.startup__track', { opacity: 0, duration: .22 }, .2)
        // Dissolve a superfície antes de expandir o contorno sobre a página.
        .to(panel, { backgroundColor: 'transparent', duration: .12 }, 0)
        .to('.startup__veil', { opacity: 0, duration: .52, ease: 'sine.inOut' }, 0)
        .to(panel, { ...fit(panel, frame), duration: .68, ease: 'power3.inOut' }, .12)
        .to(panel, { opacity: 0, duration: .3 }, .5)
        .to(flight, { ...fit(flight, destination), duration: .82, ease: 'power3.inOut' }, .02)
        .set(destination, { visibility: 'visible' }, .84)
        .set(flight, { visibility: 'hidden' }, .84)
        .fromTo('.bar__brand span, .bar__tag, .theme-toggle, .bar__bottom', cut, { ...open, stagger: .045, duration: .42 }, .09)
        .fromTo('.ihead, .eyebrow', cut, { ...open, duration: .38, stagger: .05 }, .08)
        .fromTo('.intro__title span', { clipPath: 'inset(100% 0 0 0)', y: 10 }, { ...open, y: 0, stagger: .09, duration: .48 }, .12)
        .fromTo('.intro__desc, .specs__title, .readout', cut, { ...open, duration: .42, stagger: .035 }, .23)
        .from('.intro__divider', { scaleX: 0, transformOrigin: 'left', duration: .45 }, .24)
        .from('.ifield, .ifoot', { opacity: 0, y: 7, duration: .34, stagger: .065 }, .36)
    })
    window.addEventListener('resize', finish, { once: true })
  }

  function shortcut(event) {
    if (event.key !== 'Enter' || event.repeat || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return
    event.preventDefault()
    enter()
  }

  function adapt() {
    if (!motion.matches) return
    if (entering) transition?.progress(1)
    else boot.progress(1)
  }

  const boot = gsap.timeline({ paused: true })
  cells.forEach((cell, index) => {
    // Uma pausa curta separa cada grupo de quatro segmentos.
    const start = .25 + index * .058 + Math.floor(index / 4) * .095
    boot.to(cell, { scaleX: 1, duration: .17, ease: 'power2.out' }, start)
      .call(() => { value.textContent = Math.round((index + 1) * 100 / cells.length) + '%' }, [], start + .15)
  })
  boot.fromTo('.startup__sheen', { x: '-100%' }, { x: '100%', duration: .52, ease: 'sine.inOut' }, .8)
  boot.call(() => {
    status.textContent = 'Pronto'
    button.disabled = false
    button.focus({ preventScroll: true })
  })
  boot.to('.startup__signal path', { strokeDashoffset: 0, duration: .24 }, '<')
  boot.fromTo(button, { '--unlock': '0%' }, { '--unlock': '100%', duration: .26 }, '<')
    .fromTo(status, { x: 4 }, { x: 0, duration: .24 }, '<')
  button.addEventListener('click', enter, { once: true })
  document.addEventListener('keydown', shortcut)
  motion.addEventListener('change', adapt)
  // O acesso continua disponível mesmo se o relógio da animação for suspenso.
  watchdog = setTimeout(() => boot.progress(1), 2300)
  if (motion.matches) boot.progress(1)
  else boot.play()
}
