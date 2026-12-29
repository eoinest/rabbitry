import { expect, test, type Page } from '@playwright/test'
import { signIn, waitForAccount } from './signIn'
import { importTestHerd } from './importTestHerd'

const image = {
  name: 'photo.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  ),
}

async function choose(page: Page, action: string, count = 1) {
  const picker = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: action }).tap()
  await (await picker).setFiles(Array.from({ length: count }, () => image))
}

test.use({ viewport: { width: 320, height: 740 }, hasTouch: true, isMobile: true })

test('Add photos aligns with the right edge of Export on phones and desktops', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('link', { name: /Poppy/ }).tap()
  const rightEdge = (name: string) =>
    page
      .getByRole('button', { name, exact: true })
      .evaluate((button) => button.getBoundingClientRect().right)
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 740 })
    expect(await rightEdge('Add photos')).toBe(await rightEdge('Export'))
  }
})

test('upload, replace and remove a herd logo before creating any records', async ({ page }) => {
  await signIn(page)
  await page.goto('/settings')
  await waitForAccount(page)
  await page.getByLabel('Farm name').fill('Unsaved name')
  await choose(page, 'Upload logo')
  const logo = page.getByRole('banner').getByAltText('Herd logo')
  await expect(logo).toBeVisible()
  await expect(page.getByLabel('Farm name')).toHaveValue('Unsaved name')
  const original = await logo.getAttribute('src')
  await choose(page, 'Replace logo')
  await expect(logo).not.toHaveAttribute('src', original!)
  expect((await page.request.get(original!)).status()).toBe(404)
  const url = await logo.getAttribute('src')
  await page.getByRole('link', { name: 'RabbitTree home' }).tap()
  await expect(page.getByText('Add rabbit')).toBeVisible()
  expect(await (await page.reload())?.text()).toContain(url)
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Remove logo' }).tap()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).tap()
  await expect(logo).toHaveCount(0)
  expect((await page.request.get(url!)).status()).toBe(404)
})

test('private gallery survives reload, rejects stale edits, enforces 16 and deletes with the rabbit', async ({
  page,
  context,
  browser,
}) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('link', { name: /Poppy/ }).tap()
  const otherTab = await context.newPage()
  await otherTab.goto(page.url())
  await waitForAccount(otherTab)
  await choose(page, 'Add photos', 2)
  const photos = page.getByRole('img', { name: /View photo/ })
  await expect(photos).toHaveCount(2)
  const url = await photos.first().getAttribute('src')
  const response = await page.request.get(url!)
  expect(response.status()).toBe(200)
  expect(response.headers()['cache-control']).toBe('private, no-store')
  expect(response.headers()['content-type']).toBe('image/webp')
  await expect
    .poll(() => photos.first().evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(1)
  await otherTab.locator('input[type=file]').setInputFiles(image)
  await expect(otherTab.getByRole('alert')).toContainText('changed in another tab')
  await otherTab.close()

  const other = await browser.newPage()
  try {
    const privateImage = new URL(url!, page.url()).href
    expect((await other.request.get(privateImage)).status()).toBe(401)
    await signIn(other, new URL('/api/login', page.url()).href)
    expect((await other.request.get(privateImage)).status()).toBe(404)
  } finally {
    await other.close()
  }
  const html = await (await page.reload())?.text()
  expect(html).toContain(url)
  await waitForAccount(page)
  await choose(page, 'Add photos', 15)
  await expect(page.getByRole('alert')).toContainText('14 more')
  await choose(page, 'Add photos', 14)
  await expect(photos).toHaveCount(16, { timeout: 15000 })
  await expect(page.getByRole('button', { name: 'Add photos' })).toHaveCount(0)
  expect(await page.locator('body').evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(320)
  await photos.first().tap()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Next photo' }).tap()
  await expect(dialog.getByText('Photo 2 of 16')).toBeVisible()
  await dialog.getByRole('button', { name: 'Previous photo' }).tap()
  await dialog.getByRole('button', { name: 'Remove photo' }).tap()
  await dialog.getByRole('button', { name: 'Remove', exact: true }).tap()
  await expect(photos).toHaveCount(15)
  expect((await page.request.get(url!)).status()).toBe(404)
  const remaining = await photos.first().getAttribute('src')
  await page.getByRole('link', { name: 'Edit', exact: true }).tap()
  await page.getByRole('button', { name: 'Delete rabbit' }).tap()
  await dialog.getByRole('button', { name: 'Delete rabbit' }).tap()
  await expect(page).toHaveURL(/\/rabbits$/)
  expect((await page.request.get(remaining!)).status()).toBe(404)
})

test('large images are resized before upload and partial batches keep successful photos', async ({
  page,
}) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('link', { name: /Poppy/ }).tap()
  const input = page.locator('input[type=file]:enabled')
  const large = { ...image, buffer: Buffer.concat([image.buffer, Buffer.alloc(5 * 1024 * 1024)]) }
  const invalid = { ...image, buffer: Buffer.from('not an image') }
  await input.setInputFiles([large, invalid])
  await expect(page.getByRole('alert')).toContainText('1 of 2 uploaded')
  await expect(page.getByAltText('View photo 1')).toBeVisible()
  await page.reload()
  await expect(page.getByAltText('View photo 1')).toBeVisible()
  await input.setInputFiles(image)
  await expect(page.getByAltText('View photo 2')).toBeVisible()
})
