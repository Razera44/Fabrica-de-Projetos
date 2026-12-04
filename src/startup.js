import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'

gsap.registerPlugin(Flip)

// Só há frames entre um movimento real do ponteiro e a estabilização da malha.
function attachParallax(loader, field, signal) {
  const disabled = matchMedia('(pointer: coarse), (prefers-reduced-motion: reduce)')
  let x = 0, y = 0
  let targetX = 0, targetY = 0
  let frame = 0

  function draw() {
    x += (targetX - x) * .16
    y += (targetY - y) * .16
    const settled = Math.abs(targetX - x) + Math.abs(targetY - y) < .06
    if (settled) {
      x = targetX
      y = targetY
    }
    field.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`
    frame = settled ? 0 : requestAnimationFrame(draw)
  }
  function aim(nextX, nextY) {
    targetX = nextX
    targetY = nextY
    if (!frame && (targetX !== x || targetY !== y)) frame = requestAnimationFrame(draw)
  }
  function move(event) {
    if (disabled.matches || event.pointerType !== 'mouse') return
    aim((event.clientX / window.innerWidth - .5) * 16, (event.clientY / window.innerHeight - .5) * 16)
  }
  function reset() {
    cancelAnimationFrame(frame)
    frame = 0
    x = 0
    y = 0
    field.style.removeProperty('transform')
  }
  loader.addEventListener('pointermove', move, { passive: true, signal })
  loader.addEventListener('pointerleave', () => aim(0, 0), { signal })
  disabled.addEventListener('change', reset, { signal })
  // Congela a posição atual para que a malha não salte ao começar o fade.
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true })
}

export function awaken() {
  const loader = document.querySelector('#startup')
  const app = document.querySelector('#app')
  const select = gsap.utils.selector(loader)
  const content = gsap.utils.selector(app)
  const panel = loader.querySelector('.startup__panel')
  const logo = panel.querySelector('.startup__console img')
  const button = loader.querySelector('#startup-enter')
  const status = loader.querySelector('#startup-status')
  const value = loader.querySelector('#startup-value')
  const retry = loader.querySelector('#startup-retry')
  const recovered = !retry.hidden
  const cells = select('.startup__track b')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const interactions = new AbortController()
  const lifecycle = new AbortController()
  const boot = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } })
  let entering = false
  let finished = false
  let flight
  let context
  let watchdog

  function finish() {
    if (finished) return
    finished = true
    clearTimeout(watchdog)
    interactions.abort()
    lifecycle.abort()
    boot.kill()
    // Restaura inclusive as propriedades originais do cabeçalho antes de liberar o foco.
    context?.revert()
    flight?.remove()
    loader.remove()
    app.inert = false
    app.querySelector('.intro__title')?.focus({ preventScroll: true })
  }

  function enter() {
    if (entering || button.disabled) return
    entering = true
    watchdog = setTimeout(finish, 1700)
    interactions.abort()
    loader.inert = true
    boot.progress(1).kill()
    const frame = app.querySelector('.intro__frame')
    const destination = app.querySelector('.bar__brand img')
    if (motion.matches || !frame || !destination) return finish()

    // Apenas a pose atual e os dois destinos são medidos, antes da primeira interpolação.
    const bounds = logo.getBoundingClientRect()
    flight = logo.cloneNode()
    flight.alt = ''
    loader.append(flight)
    window.addEventListener('resize', finish, { once: true, signal: lifecycle.signal })
    context = gsap.context(() => {})
    context.add(() => {
      gsap.set(app, { visibility: 'visible' })
      gsap.set(flight, { position: 'fixed', left: bounds.left, top: bounds.top,
        width: bounds.width, height: bounds.height, backgroundColor: '#000', pointerEvents: 'none' })
      gsap.set([logo, destination], { visibility: 'hidden' })
      const fit = (from, to) => Flip.fit(from, to, { scale: true, getVars: true })
      const panelFit = fit(panel, frame)
      const logoFit = fit(flight, destination)
      const exit = gsap.timeline({ defaults: { ease: 'power3.out' }, onComplete: finish })
      exit.addLabel('exitStart', 0)
        .addLabel('panelMorph', .14)
        .addLabel('logoFlight', .17)
        .addLabel('contentReveal', .34)
        .addLabel('transitionEnd', 1.08)
        .to(button, { opacity: 0, duration: .13 }, 'exitStart')
        .to(select('.startup__signal, .startup__meter, .startup__brand, .startup__shield, .startup__console span'),
          { opacity: 0, stagger: .018, duration: .13 }, 'exitStart')
        .to(select('.startup__track'), { scaleY: .3, scaleX: .94, opacity: 0, duration: .2 }, 'exitStart')
        .fromTo(select('.startup__trace path'), { strokeDasharray: '.18 .82', strokeDashoffset: 0, opacity: .75 },
          { strokeDashoffset: -1, opacity: 0, duration: .48 }, 'exitStart')
        .to(panel, { ...panelFit, duration: .59, ease: 'power3.inOut' }, 'panelMorph')
        .to(panel, { opacity: 0, duration: .34 }, 'contentReveal')
        .to(select('.startup__veil'), { opacity: 0, duration: .58, ease: 'sine.inOut' }, 'panelMorph')
        .to(flight, { ...logoFit, duration: .69, ease: 'power3.inOut' }, 'logoFlight')
        .set(destination, { visibility: 'visible' }, 'logoFlight+=.69')
        .set(flight, { visibility: 'hidden' }, 'logoFlight+=.69')
        .from(content('.bar__top, .bar__bottom'), { opacity: 0, duration: .36, stagger: .05 }, 'contentReveal')
        .from(content('.intro__inner'), { opacity: 0, duration: .4 }, 'contentReveal')
        .from(content('.intro__title span'), { y: 6, opacity: 0, stagger: .045, duration: .32 }, 'contentReveal+=.14')
        .from(content('.ifield__wrap, .intro__cta'), { opacity: 0, stagger: .045, duration: .26 }, 'transitionEnd-=.35')
    })
  }

  function shortcut(event) {
    if (button.disabled || event.defaultPrevented || event.key !== 'Enter' || event.repeat ||
        event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return
    event.preventDefault()
    enter()
  }

  function unlock() {
    retry.hidden = true
    value.hidden = false
    status.textContent = 'Pronto'
    button.disabled = false
    // A confirmação acompanha o evento real, mesmo com a sequência visual em curso.
    boot.to(select('.startup__signal path'), { strokeDashoffset: 0, duration: .2 }, boot.time())
    if (motion.matches || recovered) boot.progress(1)
    else boot.play()
    button.focus({ preventScroll: true })
  }

  function adapt() {
    if (!motion.matches) return
    if (entering) finish()
    else boot.progress(1)
  }

  boot.addLabel('awakening', 0)
    .addLabel('identity', .13)
    .addLabel('handshake', .36)
    .from(select('.startup__map'), { opacity: .2, duration: .36 }, 'awakening')
    .from(select('.startup__circuits, .startup__nodes'), { opacity: .02, stagger: .06, duration: .28 }, 'awakening')
    .from(select('.startup__trace path'), { strokeDashoffset: 1, duration: .62 }, 'awakening')
    .from(select('.startup__identity'), { opacity: .6, duration: .36 }, 'identity')
    .from(logo, { clipPath: 'inset(44% 0)', duration: .34 }, 'identity')
    .from(select('.startup__brand h1 span'), { clipPath: 'inset(0 0 95% 0)', y: 5,
      stagger: .07, duration: .43 }, 'identity')
    .from(select('.startup__shield'), { opacity: .25, y: 4, duration: .52 }, 'identity')
  cells.forEach((cell, index) => {
    const start = boot.labels.handshake + index * .052
    boot.to(cell, { scaleX: 1, duration: .14 }, start)
      .call(() => { value.textContent = Math.round((index + 1) * 100 / cells.length) + '%' }, [], start + .14)
  })
  boot.fromTo(select('.startup__sheen'), { xPercent: -100, x: 0 }, { xPercent: 100, duration: .5 }, 'handshake+=.32')

  document.addEventListener('sentinela:ready', unlock, { once: true, signal: lifecycle.signal })
  button.addEventListener('click', enter, { signal: interactions.signal })
  document.addEventListener('keydown', shortcut, { signal: interactions.signal })
  attachParallax(loader, loader.querySelector('.startup__field'), interactions.signal)
  motion.addEventListener('change', adapt, { signal: lifecycle.signal })
  if (motion.matches || recovered) boot.progress(1)
  else boot.play()
}
