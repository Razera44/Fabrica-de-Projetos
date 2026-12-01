import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import chromium from '@sparticuz/chromium'
import puppeteer from 'puppeteer'

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4173', '--strictPort'])
let browser
try {
  browser = await puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true })
  for (const [width, height, theme, motion] of [[1440,900,'dark','no-preference'],[390,844,'light','no-preference'],[320,700,'dark','reduce']]) {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(String(error)))
    await page.setViewport({ width, height })
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }, { name: 'prefers-reduced-motion', value: motion }])
    await page.goto('http://localhost:4173', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('#startup-enter:enabled', { visible: true })
    assert.equal(await page.$eval('#startup-value', el => el.textContent), '100%')
    assert.equal(await page.$eval('html', el => el.dataset.theme), theme)
    if (width === 390) await page.click('#startup-enter')
    else await page.keyboard.press('Enter')
    await page.waitForFunction(() => !document.querySelector('#startup') && !document.querySelector('#app').inert)
    assert.equal(await page.evaluate(() => document.activeElement.matches('.intro__title')), true)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await page.click('.theme-toggle')
    await page.type('#company', 'Beta Sentinela')
    await page.type('#responsavel', 'Teste')
    await page.click('.intro__cta')
    await page.waitForSelector('.qopts')
    if (motion === 'reduce') {
      for (let index = 0; index < 20; index++) {
        await page.waitForSelector('.qopts .opt')
        const previous = await page.$('.qopts')
        await page.click('.qopts .opt')
        await page.click('.qfoot .btn--primary')
        await page.waitForFunction(el => !el.isConnected, {}, previous)
        await previous.dispose()
      }
      await page.click('.done__cta')
      await page.waitForSelector('.results__company')
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  if (browser) await browser.close()
  server.kill()
}
