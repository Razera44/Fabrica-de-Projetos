// Após npm run build: node --test tests/startup.browser.mjs
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import puppeteer from 'puppeteer'
import { preview } from 'vite'

let browser, server, url

before(async () => {
  server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
  url = server.resolvedUrls.local[0]
  browser = await puppeteer.launch()
})

after(async () => {
  await browser?.close()
  if (server) await new Promise(resolve => server.httpServer.close(resolve))
})

async function pageFor(t, onRequest) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.setRequestInterception(true)
  page.on('request', request => {
    // O teste de interação funciona também em CI sem acesso ao Google Fonts.
    if (new URL(request.url()).hostname === 'fonts.googleapis.com') {
      return request.respond({ status: 200, contentType: 'text/css', body: '' })
    }
    if (onRequest?.(request)) return
    return request.continue()
  })
  return page
}

async function ready(page) {
  await page.goto(url)
  await page.waitForSelector('#startup-enter:enabled')
  assert.deepEqual(await page.evaluate(() => [
    document.querySelector('#startup-status').textContent,
    document.querySelector('#app').inert,
    document.activeElement.id
  ]), ['Pronto', true, 'startup-enter'])
}

async function entered(page) {
  await page.waitForFunction(() => !document.querySelector('#startup'))
  assert.deepEqual(await page.evaluate(() => [
    document.querySelector('#app').inert,
    document.activeElement.matches('.intro__title'),
    getComputedStyle(document.querySelector('.bar__brand img')).visibility,
    document.querySelector('.intro__inner').style.opacity
  ]), [false, true, 'visible', ''])
}

test('clique abre o diagnóstico mesmo antes de terminar a sequência', async t => {
  const page = await pageFor(t)
  // O clique acontece no próprio evento, logo depois de o loader desbloquear.
  await page.evaluateOnNewDocument(() => {
    document.addEventListener('sentinela:ready', () => queueMicrotask(() => {
      window.visualAtEntry = document.querySelector('#startup-value').textContent
      document.querySelector('#startup-enter').click()
    }), { once: true })
  })
  await page.goto(url)
  await entered(page)
  assert.notEqual(await page.evaluate(() => window.visualAtEntry), '100%')
  await page.type('#company', 'Empresa de teste')
  await page.type('#responsavel', 'Ana')
  await page.click('.intro__cta')
  await page.waitForSelector('.qframe')
})

test('Enter e cliques repetidos disparam um único voo', async t => {
  const page = await pageFor(t)
  await ready(page)
  await page.keyboard.press('Enter')
  assert.equal(await page.evaluate(() => {
    const button = document.querySelector('#startup-enter')
    button.click()
    button.click()
    return document.querySelectorAll('#startup > img').length
  }), 1)
  await entered(page)
})

test('redimensionar ou reduzir movimento durante o voo encerra e limpa o Flip', async t => {
  const page = await pageFor(t)
  for (const change of ['resize', 'motion']) {
    await ready(page)
    await page.click('#startup-enter')
    if (change === 'resize') await page.setViewport({ width: 480, height: 690 })
    else await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
    await entered(page)
  }
})

test('watchdog devolve o foco se o relógio da animação parar na saída', async t => {
  const page = await pageFor(t)
  await page.evaluateOnNewDocument(() => {
    const schedule = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = callback => schedule(time => {
      if (!document.querySelector('#startup[inert]')) callback(time)
    })
  })
  await ready(page)
  await page.click('#startup-enter')
  await page.waitForFunction(() => !document.querySelector('#startup'), { polling: 50 })
  await entered(page)
})

test('movimento reduzido conclui os doze segmentos e desliga o parallax', async t => {
  const page = await pageFor(t)
  await ready(page)
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  await page.mouse.move(80, 90)
  await page.waitForFunction(() => document.querySelector('#startup-value').textContent === '100%')
  assert.deepEqual(await page.evaluate(() => [
    [...document.querySelectorAll('.startup__track b')].filter(cell =>
      new DOMMatrix(getComputedStyle(cell).transform).a === 1).length,
    getComputedStyle(document.querySelector('.startup__scan')).animationName,
    getComputedStyle(document.querySelector('.startup__field')).transform
  ]), [12, 'none', 'none'])
  await page.keyboard.press('Enter')
  await entered(page)
})

test('parallax responde ao mouse e a entrada por toque funciona com o fundo estável', async t => {
  const page = await pageFor(t)
  await ready(page)
  await page.mouse.move(10, 25)
  await page.waitForFunction(() => {
    const transform = getComputedStyle(document.querySelector('.startup__field')).transform
    return transform !== 'none' && new DOMMatrix(transform).m41 < 0
  })
  await page.setViewport({ width: 375, height: 740, isMobile: true, hasTouch: true })
  await ready(page)
  await page.touchscreen.tap(16, 32)
  assert.equal(await page.$eval('.startup__field', field => getComputedStyle(field).transform), 'none')
  await page.tap('#startup-enter')
  await entered(page)
})

test('painel e ação cabem nas seis larguras, nos dois temas e com ampliação', async t => {
  const page = await pageFor(t)
  for (const theme of ['dark', 'light']) {
    await page.emulateMediaFeatures([
      { name: 'prefers-color-scheme', value: theme },
      { name: 'prefers-reduced-motion', value: 'reduce' }
    ])
    await ready(page)
    for (const [width, zoom] of [[320,1], [375,1], [768,1], [1024,1], [1440,1], [1920,1], [640,2], [320,2]]) {
      await page.setViewport({ width, height: 720 })
      await page.evaluate(z => { document.documentElement.style.zoom = z }, zoom)
      const layout = await page.evaluate(() => {
        const loader = document.querySelector('#startup')
        const panel = document.querySelector('.startup__panel').getBoundingClientRect()
        const button = document.querySelector('#startup-enter').getBoundingClientRect()
        return {
          theme: document.documentElement.dataset.theme,
          fits: loader.scrollWidth <= loader.clientWidth + 1 && panel.left >= 0 && panel.right <= innerWidth,
          target: button.height >= 44 && button.right <= innerWidth
        }
      })
      assert.deepEqual(layout, { theme, fits: true, target: true }, theme + ' ' + width + 'px × ' + zoom)
    }
  }
})

test('bundle atrasado mantém o bloqueio, oferece recarga e se recupera quando chega', async t => {
  let pending
  const page = await pageFor(t, request => {
    if (request.resourceType() !== 'script' || pending) return false
    pending = request
    return true
  })
  const navigation = page.goto(url)
  await page.waitForSelector('#startup-enter:disabled')
  await page.keyboard.press('Enter')
  assert.equal(await page.$eval('#app', app => app.inert), true)
  await page.waitForSelector('#startup-retry:not([hidden])', { timeout: 15000 })
  assert.equal(await page.$eval('#startup-status', el => el.textContent), 'Falha ao carregar')
  await pending.continue()
  await navigation
  await page.waitForSelector('#startup-enter:enabled')
  assert.deepEqual(await page.evaluate(() => [
    document.querySelector('#startup-retry').hidden,
    document.querySelector('#startup-value').textContent
  ]), [true, '100%'])
  await page.keyboard.press('Enter')
  await entered(page)
})
