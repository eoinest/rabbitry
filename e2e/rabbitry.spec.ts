import { expect, test, type Page } from '@playwright/test'
import { importTestHerd } from './importTestHerd'
const base = '/'

async function expectEmptyHerd(page: Page) {
  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: 'Add rabbit' })).toBeVisible()
  await expect(main.getByRole('button')).toHaveText(['Import file'])
  await expect(main.getByRole('button', { name: 'Import file' })).toBeEnabled()
  await expect(main.getByRole('heading')).toHaveCount(0)
}

test('welcome screens omit the demo and only link to the source when signed out', async ({
  page,
}) => {
  test.skip(!!process.env.RABBITRY_URL, 'Uses the isolated test login')
  const response = await page.goto(base)
  expect(await response?.text()).toContain('Add rabbit')
  await expect(page.getByRole('link', { name: /Sign in/ })).toBeVisible()
  const source = page.getByRole('link', { name: 'Free and open source' })
  await expect(source).toBeVisible()
  await expectEmptyHerd(page)
  await expect(page.getByText('Saved in this browser only')).toHaveCount(0)
  const sample = page.getByRole('button', { name: 'Try a sample herd' })
  await expect(sample).toHaveCount(0)

  await page.getByRole('link', { name: /Sign in/ }).click()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeEnabled()
  await expect(source).toHaveCount(0)
  await expect(sample).toHaveCount(0)
  await expectEmptyHerd(page)
})

test('import a herd, download a pedigree PDF and reload the saved records', async ({ page }) => {
  await page.goto(base)
  await importTestHerd(page)
  await page.getByRole('link', { name: /Poppy/ }).click()
  await expect(page.getByRole('link', { name: 'Maple' })).toBeVisible()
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
  await expect(page.getByLabel('Name', { exact: true }).first()).toHaveValue('Poppy')
  await page.getByRole('link', { name: 'Back' }).click()
  await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
})
test('local record persists and can be deleted', async ({ page }) => {
  await page.goto(base)
  await expect(page.getByRole('button', { name: 'Import file' })).toBeEnabled()
  await page.getByText('Add rabbit').click()
  await page.getByLabel('Name', { exact: true }).fill('Meadow')
  await expect(page.getByRole('link', { name: 'Free and open source' })).toHaveCount(0)
  await page.getByLabel('Tattoo', { exact: true }).fill('FM002')
  await page.getByText('Save', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Meadow' })).toBeVisible()
  await expect(page.getByText('Saved in this browser only')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Meadow' })).toBeVisible()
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
  await page.getByRole('link', { name: /Ruby/ }).click()
  await expect(page.getByText('Circular ancestry')).toBeVisible()
  await page.getByRole('button', { name: 'Import or export' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /Rabbit Register/ }).click()
  const stream = await (await download).createReadStream()
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  expect(Buffer.concat(chunks).toString()).toEqual(xml)
})

for (const account of [true, false]) {
  test(`${account ? 'Account' : 'Local'} edits keep the draft when another tab saves first`, async ({
    page,
  }) => {
    test.skip(account && !!process.env.RABBITRY_URL, 'Uses the isolated test login')
    await page.goto(account ? '/api/login' : '/')
    await expect(page.getByRole('button', { name: 'Import file' })).toBeEnabled()
    await page.getByText('Add rabbit').click()
    await page.getByLabel('Name', { exact: true }).fill('Cloud')
    await page.getByText('Save', { exact: true }).click()
    await page.getByRole('heading', { name: 'Cloud' }).waitFor()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Cloud' })).toBeVisible()
    if (account) await expect(page.getByRole('button', { name: 'Sign out' })).toBeEnabled()
    await page.getByText('Edit', { exact: true }).click()
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Cloud')
    const other = await page.context().newPage()
    await other.goto(page.url())
    await expect(other.getByRole('button', { name: 'Save' })).toBeEnabled()
    await other.getByLabel('Name', { exact: true }).fill('Updated elsewhere')
    await other.getByRole('button', { name: 'Save' }).click()
    await expect(other.getByRole('heading', { name: 'Updated elsewhere' })).toBeVisible()
    await other.close()
    await page.getByLabel('Name', { exact: true }).fill('New name')
    await page.getByText('Save', { exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('changed in another tab')
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue('New name')
    await page.reload()
    await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled()
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Updated elsewhere')
  })
}
