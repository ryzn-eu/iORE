import { test, expect } from '@playwright/test'
import { getPlatformProxy } from 'wrangler'
import { readFileSync } from 'node:fs'
import { makeHandler } from '../src/worker.js'

async function fits(page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(1)
}
test('Public navigation and layout', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  await page.goto('/')
  for (const width of [320, 360, 375, 390, 428, 540, 600, 768, 820, 960, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 844 })
    await fits(page)
    await expect(page.locator('.service')).toHaveCount(4)
    await expect(page.locator('.search')).toBeVisible()
    const unitsFit = await page.locator('.quantity span').evaluateAll((spans) =>
      spans.every((span) => span.clientHeight <= Math.ceil(parseFloat(getComputedStyle(span).lineHeight))),
    )
    expect(unitsFit).toBe(true)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#burger').click()
  await page.locator('#menu a[href="#offers"]').click()
  await page.locator('[data-filter="Impresa"]').click()
  await expect(page.locator('#plans .card')).toHaveCount(3)
  await page.locator('[data-filter="Tutte"]').click()
  await page.locator('#more').click()
  await expect(page.locator('#plans .card')).toHaveCount(9)
  await page.locator('[data-service="3"]').last().click()
  await expect(page.locator('dialog')).toContainText('FTTH')
  await page.keyboard.press('Escape')
  await page.locator('[data-slide="1"]').click()
  await expect(page.locator('h1')).toContainText('La tua spesa')
  await page.locator('[data-search]').click()
  await page.locator('#query').fill('PDR')
  await page.locator('#results [data-faq="2"]').click()
  await expect(page.locator('#questions details').nth(2)).toHaveAttribute('open', '')
  await page.locator('#inputs input[type=number]').nth(2).fill('31')
  await expect(page.locator('#breakdown')).toContainText('24,63')
  expect(errors).toEqual([])
})

for (const width of [390, 1440])
  test('Order to D1, key, history, logout ' + width, async ({ page }) => {
    const proxy = await getPlatformProxy({ persist: false })
    const DB = proxy.env.DB
    const sql = readFileSync('migrations/0001_portal.sql', 'utf8')
      .replace(/^--.*$/gm, '')
      .split(';')
      .filter((s) => s.trim())
    await DB.batch(sql.map((s) => DB.prepare(s)))
    const handle = makeHandler(async (token) => {
      if (token === 'test-session') return 'test-user'
      throw Error()
    })
    const errors = []
    const records = new Map()
    const get = (url) => {
      const item = records.get(String(url).split('richieste_servizi/')[1].slice(0, 13))
      return url.endsWith('/codiceUtente.json') ? item?.codiceUtente : item
    }
    const original = globalThis.fetch
    globalThis.fetch = async (url, ...args) =>
      String(url).includes('firebasedatabase.app') ? Response.json(get(url) || null) : original(url, ...args)
    try {
      await page.setViewportSize({ width, height: 900 })
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (e) => {
        if (e.type() === 'error') errors.push(e.text())
      })
      const fixture = {
        idToken: 'test-session',
        email: 'utente@example.org',
        localId: 'test-user',
        expiresIn: 3600,
      }
      await page.route('**/config.js', (route) =>
        route.fulfill({ contentType: 'text/javascript', body: 'export const workerOrigin="/test-worker"' }),
      )
      await page.route('https://**/*', async (route) => {
        const req = route.request(),
          url = req.url()
        if (url.startsWith('https://identitytoolkit.googleapis.com/')) return route.fulfill({ json: fixture })
        if (
          url.startsWith(
            'https://horizongls-default-rtdb.europe-west1.firebasedatabase.app/richieste_servizi/',
          )
        ) {
          if (req.method() === 'PUT') {
            const data = req.postDataJSON()
            records.set(String(data.id), data)
            return route.fulfill({ status: 204 })
          }
          return route.fulfill({ json: get(url) || null })
        }
        return route.abort()
      })
      await page.route('**/test-worker/**', async (route) => {
        const req = route.request()
        const response = await handle(
          new Request('https://example.test/' + req.url().split('/test-worker/')[1], {
            method: req.method(),
            headers: { 'Content-Type': 'application/json', Authorization: req.headers().authorization },
            body: req.postData(),
          }),
          { DB },
        )
        await route.fulfill({
          status: response.status,
          contentType: 'application/json',
          body: await response.text(),
        })
      })
      const click = (s) => page.locator(s).first().click({ timeout: 6000 })
      await page.goto('/')
      await click('[data-plan="0"]')
      await click('[data-order]')
      await page.fill('input[name=email]', fixture.email)
      await page.fill('input[name=password]', 'local-fixture')
      await click('#login [type=submit]')
      await expect(page.locator('#order')).toBeVisible()
      await fits(page)
      for (const [k, v] of Object.entries({
        nome: 'Mario',
        cognome: 'Esempio',
        telefono: '00000000',
        tax: '00000000000',
        address: 'Via esempio 1, Test',
      }))
        await page.fill('[name=' + k + ']', v)
      for (const box of await page.locator('#order [type=checkbox]').all()) await box.check()
      await click('#order [type=submit]')
      await expect(page.locator('dialog')).toContainText('Richiesta inviata')
      await click('dialog [data-account=supply]')
      await expect(page.locator('#panel')).toContainText('Nuovo Ordine')
      await fits(page)
      await click('aside [href="#area/keys"]')
      await expect(page.locator('[data-issue]').first().locator('..').locator('..')).toContainText('Luce')
      await click('[data-issue]')
      await click('#issue [type=submit]')
      await expect(page.locator('#secret')).toBeVisible()
      const key = await page.locator('#secret').inputValue()
      expect(key).toMatch(/^iore_live_/)
      const [order] = records.values()
      expect(JSON.stringify(order)).not.toContain(key)
      const sample = {
        supply: order.utenzeIore[0].codiceUtenza,
        code: order.codiceUtente,
        day: new Date().toISOString().slice(0, 10),
        value: 12.5,
        unit: 'kWh',
      }
      const res = await handle(
        new Request('https://example.test/v1/consumption', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
          body: JSON.stringify(sample),
        }),
        { DB },
      )
      expect(res.status).toEqual(200)
      await click('[data-done]')
      await expect(page.locator('#secret')).toHaveCount(0)
      await click('aside [href="#area/usage"]')
      await expect(page.locator('#chart')).toContainText('12,5 kWh')
      await click('[data-manual]')
      await page.fill('#manual input[name=value]', '120')
      await click('#manual [type=submit]')
      await expect(page.locator('#history')).toContainText('120 kWh')
      await fits(page)
      if (process.env.CAPTURES)
        await page.screenshot({ path: process.env.CAPTURES + '/area-' + width + '.png' })
      await click('aside [href="#area/keys"]')
      await click('[data-revoke]')
      await click('#revoke [type=submit]')
      await expect(page.locator('[data-revoke]')).toHaveCount(0)
      for (const name of ['profile', 'bills', 'support', 'overview']) {
        await click('aside [href="#area/' + name + '"]')
        await expect(page.locator('#panel .card').first()).toBeVisible()
        await fits(page)
      }
      expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(key)
      await click('[data-exit]')
      await expect(page.locator('#portal')).toBeHidden()
      await expect(page.locator('#panel')).toHaveCount(0)
      expect(errors).toEqual([])
    } finally {
      globalThis.fetch = original
      await proxy.dispose()
    }
  })

test('The HTTP entry point upgrades to HTTPS before login', async ({ page }) => {
  const address = 'http://ioregreen.it/?test#offers'
  const requests = []
  await page.route('**/*', (route) => {
    const url = route.request().url()
    requests.push(url)
    if (url.startsWith('http://ioregreen.it/?test'))
      return route.fulfill({ contentType: 'text/html', body: readFileSync('../index.html', 'utf8') })
    if (url.startsWith('https://ioregreen.it/?test'))
      return route.fulfill({ contentType: 'text/html', body: '<p>HTTPS</p>' })
    return route.abort()
  })
  await page.goto(address, { waitUntil: 'commit' })
  await expect(page).toHaveURL(address.replace('http:', 'https:'))
  expect(requests.some((r) => r.includes('identitytoolkit'))).toBeFalsy()
})
test('ERP and support stay usable without a Worker, including after a fresh login', async ({ page }) => {
  const records = []
  await page.setViewportSize({ width: 360, height: 800 })
  await page.route('**/config.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: 'export const workerOrigin=""' }),
  )
  await page.route('https://**/*', (route) => {
    const req = route.request()
    if (req.url().includes('identitytoolkit.googleapis.com'))
      return route.fulfill({
        json: { email: 'test@example.org', localId: 'fallback', expiresIn: 3600, idToken: 'test-session' },
      })
    if (!req.url().includes('firebasedatabase.app')) return route.abort()
    if (req.method() === 'PUT') {
      records.push(req.postDataJSON())
      return route.fulfill({ status: 204 })
    }
    const item = records.find((r) => req.url().includes('/' + r.id))
    return route.fulfill({ json: req.url().endsWith('codiceUtente.json') ? item.codiceUtente : item })
  })
  const login = async () => {
    await page.fill('#login [name=email]', 'test@example.org')
    await page.fill('#login [name=password]', 'fixture')
    await page.click('#login [type=submit]')
  }
  await page.goto('/')
  await page.click('[data-custom]')
  await login()
  for (const [k, v] of Object.entries({
    nome: 'Mario',
    cognome: 'Esempio',
    telefono: '+39 (000) 000000',
    tax: '00000000000',
    address: 'Via esempio 1, Test',
  }))
    await page.fill('[name=' + k + ']', v)
  for (const box of await page.locator('#order [type=checkbox]').all()) await box.check()
  await page.click('#order [type=submit]')
  await page.click('dialog [data-account=supply]')
  await expect(page.locator('#panel')).toContainText('Nuovo Ordine')
  await page.click('aside [href="#area/support"]')
  for (const [k, v] of Object.entries({
    nome: 'Mario',
    cognome: 'Esempio',
    telefono: '00000000',
    message: 'Test locale',
  }))
    await page.fill('#help [name=' + k + ']', v)
  await page.check('#help [type=checkbox]')
  await page.click('#help [type=submit]')
  await expect(page.locator('dialog')).toContainText('Richiesta inviata')
  expect(records[1].codiceUtente).toEqual(records[0].codiceUtente)
  await page.keyboard.press('Escape')
  records[0].stato = 'In Lavorazione'
  await page.reload()
  await login()
  await page.click('aside [href="#area/supply"]')
  await expect(page.locator('#panel')).toContainText('In Lavorazione')
  await page.click('aside [href="#area/keys"]')
  await expect(page.locator('#panel')).toContainText('in attesa di collegamento')
  await expect(page.locator('[data-issue]')).toHaveCount(0)
  await page.click('#burger')
  await page.click('#menu [href="#offers"]')
  await expect(page.locator('#offers h2')).toBeInViewport()
})
