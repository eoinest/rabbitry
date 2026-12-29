import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { mockWidget, signIn } from './signIn'
import jsQR from 'jsqr'
import { importTestHerd, rabbitPath } from './importTestHerd'

test('a cage label opens the matching private rabbit after sign-in on another device', async ({
  page,
  browser,
}) => {
  test.skip(!!process.env.RABBITRY_URL, 'Uses the isolated test login')
  const account = { 'x-test-account': randomUUID() }
  await page.setExtraHTTPHeaders(account)
  await signIn(page)
  await importTestHerd(page)
  await page.getByLabel('Search records').fill('FL05')
  await page.getByRole('link', { name: /Poppy/ }).click()
  await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
  await expect(page).toHaveURL(/\?q=FL05$/)
  const { origin, pathname } = new URL(page.url())
  expect(pathname).toMatch(rabbitPath)
  const maple = await page.getByRole('link', { name: 'Maple' }).getAttribute('href')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const menu = page.getByRole('dialog', { name: 'Export Poppy' })
  const menuBox = await menu.boundingBox()
  const dialog = page.getByRole('dialog', { name: 'QR code for Poppy' })
  // Hold the lazy import so even a single frame of collapsed content is detectable.
  const { promise, resolve } = Promise.withResolvers<void>()
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() === 'script') await promise
    await route.fallback()
  })
  try {
    await page.getByRole('button', { name: 'QR code' }).click()
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('link', { name: 'Download PNG' })).toBeHidden()
    expect(await dialog.boundingBox()).toEqual(menuBox)
  } finally {
    resolve()
  }
  const image = dialog.getByRole('img', { name: 'Poppy cage label' })
  await expect(image).toBeVisible()
  expect(await dialog.boundingBox()).toEqual(menuBox)
  const downloading = page.waitForEvent('download')
  await dialog.getByRole('link', { name: 'Download PNG' }).click()
  const file = await downloading
  expect(file.suggestedFilename()).toContain('Poppy')
  const png = await readFile(await file.path())
  expect(await image.getAttribute('src')).toBe('data:image/png;base64,' + png.toString('base64'))
  const pixels = await image.evaluate(async (img: HTMLImageElement) => {
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 500
    canvas.height = Math.round((500 * img.naturalHeight) / img.naturalWidth)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    return { data: Array.from(data), width, height }
  })
  const code = jsQR(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height)
  expect(code?.data).toBe(origin + pathname)

  await dialog.getByRole('button', { name: 'Back to export options' }).click()
  expect(await menu.boundingBox()).toEqual(menuBox)

  const phone = await browser.newPage({
    extraHTTPHeaders: account,
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
  })
  try {
    await mockWidget(phone)
    const login = phone.waitForRequest((req) => new URL(req.url()).pathname === '/api/login')
    await phone.goto(code!.data, { waitUntil: 'commit' })
    expect(new URL((await login).url()).searchParams.get('returnTo')).toBe(pathname)
    await expect(phone).toHaveURL(code!.data)
    await expect(phone.getByRole('heading', { name: 'Poppy' })).toBeVisible()
    await phone.getByRole('button', { name: 'Export', exact: true }).tap()
    const sheet = phone.getByRole('dialog')
    const qr = sheet.getByRole('button', { name: 'QR code' })
    await expect(qr).toBeEnabled()
    const sheetBox = await sheet.boundingBox()
    await qr.tap()
    await expect(phone.getByRole('link', { name: 'Download PNG' })).toBeInViewport()
    expect(await sheet.boundingBox()).toEqual(sheetBox)
    expect(await phone.locator('body').evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(
      320,
    )
    await phone.getByRole('button', { name: 'Close' }).tap()
    await phone.getByRole('link', { name: 'Maple' }).tap()
    await expect(phone).toHaveURL(origin + new URL(maple!, origin).pathname)
  } finally {
    await phone.close()
  }

  await page.goto(code!.data)
  await expect(page).toHaveURL(code!.data)
  await page.getByRole('link', { name: 'Edit' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Buttercup')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page).toHaveURL(code!.data)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Buttercup' })).toBeVisible()
})

test('imported keys stay out of rabbit URLs and labels through sign-in', async ({ page }) => {
  test.skip(!!process.env.RABBITRY_URL, 'Uses the isolated test login')
  await page.setExtraHTTPHeaders({ 'x-test-account': randomUUID() })
  await signIn(page)
  await page.getByRole('link', { name: 'Import file' }).click()
  const xml =
    '<ExportedData><Animals><Record><CID>A/B #7</CID><Name>Indigo</Name></Record></Animals></ExportedData>'
  await page.locator('input[type=file]:enabled').setInputFiles({
    name: 'sample.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(xml),
  })
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByRole('link', { name: /Indigo/ }).click()
  await expect(page.getByRole('heading', { name: 'Indigo' })).toBeVisible()
  const url = new URL(page.url())
  expect(url.pathname.split('/')).toHaveLength(3)
  expect(url.pathname).toMatch(rabbitPath)
  await expect(page.getByRole('main')).not.toContainText('A/B #7')
  await expect(page.getByRole('main')).not.toContainText(url.pathname.split('/')[2])
  await page.context().clearCookies()
  await page.goto(url.href, { waitUntil: 'commit' })
  await expect(page).toHaveURL(url.href)
  await expect(page.getByRole('heading', { name: 'Indigo' })).toBeVisible()
})
