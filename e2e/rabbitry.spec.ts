import { expect, test, type Page } from '@playwright/test'
import { importTestHerd } from './importTestHerd'
const base = process.env.RABBITRY_URL || 'http://localhost:5173'

async function expectEmptyHerd(page: Page) {
  const main = page.getByRole('main')
  await expect(main.getByRole('button')).toHaveText(['Add rabbit', 'Import file'])
  await expect(main.getByRole('heading')).toHaveCount(0)
}

test('welcome screens omit the demo and only link to the source when signed out', async ({
  page,
}) => {
  const user = { name: 'Sample', email: 'sample@example.org' }
  await page.route('**/api/session', (r) => r.fulfill({ json: { configured: true, user: null } }))
  await page.goto(base)
  await expect(page.getByRole('link', { name: /Sign in/ })).toBeVisible()
  const source = page.getByRole('link', { name: 'Free and open source' })
  await expect(source).toBeVisible()
  await expectEmptyHerd(page)
  await expect(page.getByText('Saved in this browser only')).toHaveCount(0)
  const sample = page.getByRole('button', { name: 'Try a sample herd' })
  await expect(sample).toHaveCount(0)

  await page.route('**/api/session', (r) => r.fulfill({ json: { configured: true, user } }))
  await page.route('**/api/herd', (r) =>
    r.fulfill({ json: { version: 0, data: null, email: user.email } }),
  )
  await page.reload()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await expect(page.getByRole('img', { name: user.name })).toHaveText('S')
  await expect(source).toHaveCount(0)
  await expect(sample).toHaveCount(0)
  await expectEmptyHerd(page)
})

test('import a herd, download a pedigree PDF and reload the saved records', async ({ page }) => {
  await page.goto(base)
  await importTestHerd(page)
  await page.getByRole('button', { name: /Poppy/ }).click()
  await expect(page.getByRole('button', { name: 'Maple' })).toBeVisible()
  await page.getByText('Pedigree', { exact: true }).click()
  await expect(page.locator('input[value="Maple"]').first()).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByText('Download PDF').click()
  const file = await download
  expect(file.suggestedFilename()).toContain('IAGARB.pdf')
  const stream = await file.createReadStream()
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  expect(Buffer.concat(chunks).toString('ascii', 0, 5)).toBe('%PDF-')
  await page.reload()
  await expect(page.getByRole('button', { name: /Poppy/ })).toBeVisible()
})
test('local record persists and can be deleted', async ({ page }) => {
  await page.goto(base)
  await page.getByText('Add rabbit').click()
  await page.getByLabel('Name', { exact: true }).fill('Meadow')
  await expect(page.getByRole('link', { name: 'Free and open source' })).toHaveCount(0)
  await page.getByLabel('Tattoo', { exact: true }).fill('FM002')
  await page.getByText('Save', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Meadow' })).toBeVisible()
  await expect(page.getByText('Saved in this browser only')).toHaveCount(0)
  await page.reload()
  await page.getByRole('button', { name: /Meadow/ }).click()
  await page.getByText('Edit', { exact: true }).click()
  await page.getByRole('button', { name: 'Delete rabbit' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete rabbit' }).click()
  await expectEmptyHerd(page)
  await page.reload()
  await expectEmptyHerd(page)
})

test('import, review, search, and re-export Rabbit Register XML', async ({ page }) => {
  await page.goto(base)
  const xml =
    '<ExportedData><Animals><Record><CID>17</CID><Name>Ruby</Name><Sex>Doe</Sex><Ear_Num>XR4</Ear_Num><DamKey>17</DamKey></Record></Animals><Journal><Record><ID>6</ID><TEXTENTRY>sample</TEXTENTRY></Record></Journal></ExportedData>'
  await page.getByRole('button', { name: 'Import file' }).click()
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'sample.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) })
  await expect(page.getByText(/flagged for review/)).toBeVisible()
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByRole('button', { name: 'Review', exact: true }).click()
  await page.getByLabel('Search records').fill('XR4')
  await page.getByRole('button', { name: /Ruby/ }).click()
  await expect(page.getByText('Circular ancestry')).toBeVisible()
  await page.getByRole('button', { name: 'Import or export' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /Rabbit Register/ }).click()
  const stream = await (await download).createReadStream()
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  expect(Buffer.concat(chunks).toString()).toEqual(xml)
})

test('account changes never overwrite a newer herd', async ({ page }) => {
  const user = { name: 'Sample', email: 'sample@example.org' }
  const record = { version: 0, data: null as unknown, email: user.email }
  await page.route('**/api/session', (r) => r.fulfill({ json: { configured: true, user } }))
  await page.route('**/api/herd', (r) => {
    if (r.request().method() === 'GET') return r.fulfill({ json: record })
    const { data, version, email } = r.request().postDataJSON()
    if (version !== record.version || email !== record.email) return r.fulfill({ status: 409 })
    record.data = data
    return r.fulfill({ json: { version: ++record.version } })
  })
  await page.goto(base)
  await page.getByText('Add rabbit').click()
  await page.getByLabel('Name', { exact: true }).fill('Cloud')
  await page.getByText('Save', { exact: true }).click()
  await page.getByRole('heading', { name: 'Cloud' }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: /Cloud/ }).click()
  await page.getByText('Edit', { exact: true }).click()
  record.version++
  await page.getByLabel('Name', { exact: true }).fill('New name')
  await page.getByText('Save', { exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('changed in another tab')
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('New name')
})
