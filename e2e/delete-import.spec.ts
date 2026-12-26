import { test, expect } from '@playwright/test'
import { mockAccount } from './account'
import { importTestHerd } from './importTestHerd'

test.beforeEach(async ({ page }) => {
  await mockAccount(page)
})

test('deleting the last imported rabbit leaves backup and unrelated XML available', async ({
  page,
}) => {
  await page.goto(process.env.RABBITRY_URL || 'http://localhost:5173')
  await page.getByRole('button', { name: 'Import file' }).click()
  const xml =
    '<ExportedData><Animals><Record><CID>12</CID><Name>Indigo</Name><Breed>English Angora</Breed></Record></Animals><Journal><Record><ID>1</ID><TEXTENTRY>Preserve this note</TEXTENTRY></Record></Journal></ExportedData>'
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'example.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) })
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByRole('button', { name: /Indigo/ }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('button', { name: /Delete rabbit/i }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Delete/i })
    .click()
  await expect(page.getByText('No records yet.')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Import or export' }).click()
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
  await page.goto(process.env.RABBITRY_URL || 'http://localhost:5173')
  await importTestHerd(page)
  await page.getByRole('button', { name: /Maple/ }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('button', { name: /Delete rabbit/i }).click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: /Cancel/ }).click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Maple')
  await page.getByRole('button', { name: /Delete rabbit/i }).click()
  await modal.getByRole('button', { name: /Delete/i }).click()
  await page.getByRole('button', { name: /Poppy/ }).click()
  await expect(page.getByRole('button', { name: 'Maple' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ash' })).toBeVisible()
  await page.getByRole('navigation').getByText('Litters').click()
  await expect(page.getByRole('button', { name: /Ash/ })).toBeVisible()
  await page.getByRole('navigation').getByText('Wool').click()
  await expect(page.getByRole('button', { name: /245/ })).toBeVisible()
})
