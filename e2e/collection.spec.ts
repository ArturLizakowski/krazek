import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'

const CSV = fileURLToPath(new URL('./assets/collection-export.csv', import.meta.url))

async function importFixture(page: Page) {
  await page.goto('/settings')
  await page.getByTestId('import-csv-input').setInputFiles(CSV)
  await expect(page.getByText(/Zaimportowano 7, pominięto 0/)).toBeVisible()
}

function nav(page: Page) {
  return page.getByRole('navigation', { name: 'Główna nawigacja' })
}

test.describe('collection', () => {
  test('imports the CSV export of another app without duplicates', async ({ page }) => {
    await importFixture(page)
    await page.getByTestId('import-csv-input').setInputFiles(CSV)
    await expect(page.getByText(/Zaimportowano 0, pominięto 7/)).toBeVisible()

    await nav(page).getByRole('link', { name: 'Kolekcja' }).click()
    await expect(page.getByText('7 pozycji', { exact: true })).toBeVisible()
    await expect(page.getByTestId('collection-item')).toHaveCount(7)
    await expect(page.getByTestId('collection-summary')).toContainText('951,50')
  })

  test('searches, filters, sorts and switches views', async ({ page }) => {
    await importFixture(page)
    await nav(page).getByRole('link', { name: 'Kolekcja' }).click()

    await page.getByRole('searchbox', { name: 'Szukaj w kolekcji' }).fill('pokoj')
    await expect(page.getByTestId('collection-item')).toHaveCount(1)
    await expect(page.getByTestId('collection-item')).toContainText('Pokój Zero')
    await page.getByRole('searchbox', { name: 'Szukaj w kolekcji' }).fill('')

    await page.getByRole('button', { name: 'Filtry' }).click()
    const sheet = page.getByRole('dialog', { name: 'Filtry' })
    await sheet.getByRole('button', { name: 'CD', exact: true }).click()
    await sheet.getByRole('button', { name: /Pokaż wyniki/ }).click()
    await expect(page.getByTestId('collection-item')).toHaveCount(1)
    await expect(page.getByTestId('collection-item')).toContainText('Necronomicon')
    await expect(page).toHaveURL(/format=cd/)

    await page.getByRole('button', { name: 'Filtry (1)' }).click()
    await sheet.getByRole('button', { name: 'Wyczyść filtry' }).click()
    await sheet.getByRole('button', { name: /Pokaż wyniki/ }).click()
    await expect(page.getByTestId('collection-item')).toHaveCount(7)

    await page.getByLabel('Sortowanie:').selectOption('artist')
    await expect(page.getByTestId('collection-item').first()).toContainText('Almost Famous 2')

    await page.getByRole('button', { name: /Widok/ }).click()
    await expect(page.locator('[data-view="list"]')).toBeVisible()
    await expect(page.getByTestId('collection-item').first()).toContainText('135,50')
  })

  test('edits and deletes a copy', async ({ page }) => {
    await importFixture(page)
    await nav(page).getByRole('link', { name: 'Kolekcja' }).click()
    await page.getByTestId('collection-item').filter({ hasText: 'Szprycer' }).click()
    await expect(page.getByRole('heading', { name: 'Edytuj egzemplarz' })).toBeVisible()
    await expect(page.getByLabel('Kolor płyty')).toHaveValue('Pink')

    await page.getByLabel('Stan płyty').selectOption('NM')
    await page.getByRole('button', { name: 'Zapisz' }).click()
    await expect(page.getByText('Zapisano zmiany')).toBeVisible()

    await page.getByRole('button', { name: 'Usuń egzemplarz' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Usuń' }).click()
    await expect(page).toHaveURL(/\/collection$/)
    await expect(page.getByText('6 pozycji', { exact: true })).toBeVisible()
  })

  test('fills in partial imported releases from the API', async ({ page }) => {
    await importFixture(page)
    await expect(page.getByTestId('enrich-status')).toContainText('Do uzupełnienia: 6')
    await page.getByRole('button', { name: 'Uzupełnij teraz' }).click()
    // 3 of the imported releases exist in the demo data, 3 do not.
    await expect(page.getByTestId('enrich-status')).toContainText('Uzupełniono 3, błędów: 3.', { timeout: 15_000 })
  })
})

test.describe('wishlist', () => {
  test('moves a wished release into the collection', async ({ page }) => {
    await page.goto('/wishlist')
    await expect(page.getByText('Lista życzeń jest pusta')).toBeVisible()

    await page.goto('/release/12647237')
    await page.getByRole('button', { name: 'Dodaj do listy życzeń' }).click()
    await expect(page.getByText('Dodano do listy życzeń')).toBeVisible()
    await nav(page).getByRole('link', { name: 'Lista życzeń' }).click()
    await expect(page.getByTestId('wishlist-item')).toHaveCount(1)
    await expect(page.getByTestId('wishlist-item')).toContainText('The Score')

    await page.getByRole('button', { name: 'Kupione – do kolekcji' }).click()
    const dialog = page.getByRole('dialog', { name: 'Dodaj do kolekcji' })
    await dialog.getByLabel('Cena zakupu').fill('89')
    await dialog.getByRole('button', { name: 'Dodaj do kolekcji' }).click()
    await expect(page.getByText('Lista życzeń jest pusta')).toBeVisible()

    await nav(page).getByRole('link', { name: 'Kolekcja' }).click()
    await expect(page.getByTestId('collection-item')).toContainText('The Score')
  })

  test('removes an entry with undo', async ({ page }) => {
    await page.goto('/release/9372284')
    await page.getByRole('button', { name: 'Dodaj do listy życzeń' }).click()
    await expect(page.getByText('Dodano do listy życzeń')).toBeVisible()
    await page.goto('/wishlist')
    await page.getByRole('button', { name: 'Usuń z listy: Takie Rzeczy' }).click()
    await expect(page.getByText('Lista życzeń jest pusta')).toBeVisible()
    await page.getByRole('button', { name: 'Cofnij' }).click()
    await expect(page.getByTestId('wishlist-item')).toHaveCount(1)
  })
})

test.describe('backup', () => {
  test('exports a JSON backup and restores it after deleting everything', async ({ page }, testInfo) => {
    await importFixture(page)

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Eksportuj kopię zapasową (JSON)' }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/^krazek-kopia-\d{4}-\d{2}-\d{2}\.json$/)
    const backupPath = testInfo.outputPath('backup.json')
    await download.saveAs(backupPath)
    const backup = JSON.parse(readFileSync(backupPath, 'utf8'))
    expect(backup.app).toBe('krazek')
    expect(backup.collection).toHaveLength(7)

    await page.getByRole('button', { name: 'Usuń wszystkie dane' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Usuń' }).click()
    await expect(page.getByText('Usunięto wszystkie dane')).toBeVisible()

    await page.getByTestId('import-json-input').setInputFiles(backupPath)
    const dialog = page.getByRole('dialog', { name: 'Jak przywrócić kopię?' })
    await expect(dialog).toContainText('W kopii: 7 w kolekcji, 0 na liście życzeń.')
    await dialog.getByRole('button', { name: 'Zastąp' }).click()
    await expect(page.getByText('Przywrócono: 7 w kolekcji, 0 na liście życzeń.')).toBeVisible()

    await nav(page).getByRole('link', { name: 'Kolekcja' }).click()
    await expect(page.getByTestId('collection-item')).toHaveCount(7)
  })

  test('exports the collection as CSV', async ({ page }, testInfo) => {
    await importFixture(page)
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Eksportuj kolekcję (CSV)' }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/\.csv$/)
    const path = testInfo.outputPath('export.csv')
    await download.saveAs(path)
    const text = readFileSync(path, 'utf8')
    expect(text.startsWith('﻿ItemId,DiscogsReleaseId,Artist,Title')).toBe(true)
    expect(text).toContain('Pokój Zero')
  })

  test('rejects a file that is not a backup', async ({ page }) => {
    await page.goto('/settings')
    await page.getByTestId('import-json-input').setInputFiles({
      name: 'nope.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"hello":1}'),
    })
    await expect(page.getByText(/Nie udało się zaimportować pliku/)).toBeVisible()
  })
})
