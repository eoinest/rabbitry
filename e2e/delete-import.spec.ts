import { test, expect } from '@playwright/test'
import { signIn } from './signIn'
import { importTestHerd } from './importTestHerd'

test('backing up before replacement keeps the import review open', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('button', { name: 'Import file' }).click()
  const dialog = page.getByRole('dialog', { name: 'Import records' })
  await expect(
    dialog.getByRole('button', { name: /Full backup|Rabbit Register|Kintraks/ }),
  ).toHaveCount(0)
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'new.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(
      '<ExportedData><Animals><Record><CID>1</CID><Name>Indigo</Name></Record></Animals></ExportedData>',
    ),
  })
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Back up first' }).click()
  const chunks = []
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk)
  const backup = Buffer.concat(chunks).toString()
  expect(backup).toContain('Poppy')
  expect(backup).not.toContain('Indigo')
  await dialog.getByRole('button', { name: 'Replace herd' }).click()
  await expect(page.getByRole('link', { name: /Indigo/ })).toBeVisible()
})

test('deleting the last imported rabbit leaves backup and unrelated XML available', async ({
  page,
}) => {
  await signIn(page)
  await page.getByRole('button', { name: 'Import file' }).click()
  const xml =
    '<ExportedData><Animals><Record><CID>12</CID><Name>Indigo</Name><Breed>English Angora</Breed></Record></Animals><Journal><Record><ID>1</ID><TEXTENTRY>Preserve this note</TEXTENTRY></Record></Journal></ExportedData>'
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'example.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) })
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByRole('link', { name: /Indigo/ }).click()
  await page.getByRole('link', { name: 'Edit', exact: true }).click()
  await page.getByRole('button', { name: /Delete rabbit/i }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Delete/i })
    .click()
  await expect(page.getByText('No records yet.')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('link', { name: 'Export database' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /Full backup/ }).click()
  const chunks = []
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString()
  expect(text).not.toContain('Indigo')
  expect(text).toContain('Preserve this note')
  const result = JSON.parse(text)
  expect(result.data.rabbits).toHaveLength(0)
})

test('removing a parent keeps the offspring, litter and wool records', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('link', { name: /Maple/ }).click()
  await page.getByRole('link', { name: 'Edit', exact: true }).click()
  await page.getByRole('button', { name: /Delete rabbit/i }).click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: /Cancel/ }).click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Maple')
  await page.getByRole('button', { name: /Delete rabbit/i }).click()
  await modal.getByRole('button', { name: /Delete/i }).click()
  await page.getByRole('link', { name: /Poppy/ }).click()
  await expect(page.getByRole('link', { name: 'Maple' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Ash' })).toBeVisible()
  await page.getByRole('navigation').getByText('Litters').click()
  await expect(page.getByRole('link', { name: /Ash/ })).toBeVisible()
  await page.getByRole('navigation').getByText('Wool').click()
  await expect(page.getByRole('link', { name: /245/ })).toBeVisible()
})
