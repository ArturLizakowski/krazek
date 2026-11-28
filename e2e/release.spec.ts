import { expect, test, waitForServiceWorker } from './fixtures'

test.describe('release details', () => {
  test('shows metadata, tracklist and Discogs price data', async ({ page }) => {
    await page.goto('/release/24909491')
    await expect(page.getByRole('heading', { level: 2, name: 'V8T' })).toBeVisible()
    await expect(page.getByText('Ganja Mafia Label')).toBeVisible()
    await expect(page.getByText('GML014LP')).toBeVisible()
    await expect(page.getByTestId('tracklist').getByRole('listitem').first()).toBeVisible()
    await expect(page.getByTestId('market')).toContainText('Najniższa oferta')
    await expect(page.getByTestId('market')).toContainText('€')
    await expect(page.getByRole('link', { name: 'Otwórz w Discogs' })).toHaveAttribute(
      'href',
      'https://www.discogs.com/release/24909491',
    )
  })

  test('adds a copy with Goldmine grade, price and note', async ({ page }) => {
    await page.goto('/release/24909491')
    await page.getByRole('button', { name: 'Dodaj do kolekcji' }).click()
    const dialog = page.getByRole('dialog', { name: 'Dodaj do kolekcji' })
    await expect(dialog).toBeVisible()
    await dialog.getByLabel('Stan płyty').selectOption('VG+')
    await expect(dialog.getByText('Drobne ślady użycia')).toBeVisible()
    await dialog.getByLabel('Stan okładki').selectOption('NM')

    await dialog.getByLabel('Cena zakupu').fill('abc')
    await dialog.getByRole('button', { name: 'Dodaj do kolekcji' }).click()
    await expect(dialog.getByRole('alert')).toContainText('Podaj kwotę')

    await dialog.getByLabel('Cena zakupu').fill('129,99')
    await dialog.getByLabel('Notatka').fill('Numer 49/500')
    await dialog.getByRole('button', { name: 'Dodaj do kolekcji' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Dodano do kolekcji')).toBeVisible()

    const owned = page.getByTestId('owned-copies')
    await expect(owned).toContainText('W kolekcji: 1 egz.')
    await expect(owned).toContainText('VG+')
    await expect(owned).toContainText('129,99')
    await expect(page.getByRole('button', { name: 'Dodaj kolejny egzemplarz' })).toBeVisible()

    await page.getByRole('navigation', { name: 'Główna nawigacja' }).getByRole('link', { name: 'Kolekcja' }).click()
    await expect(page.getByText('1 pozycja', { exact: true })).toBeVisible()
  })

  test('toggles the wishlist', async ({ page }) => {
    await page.goto('/release/9372284')
    const button = page.getByRole('button', { name: 'Dodaj do listy życzeń' })
    await button.click()
    await expect(page.getByText('Dodano do listy życzeń')).toBeVisible()
    await expect(page.getByRole('button', { name: /Na liście życzeń/ })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: /Na liście życzeń/ }).click()
    await expect(page.getByRole('button', { name: 'Dodaj do listy życzeń' })).toBeVisible()
  })

  test('shows saved data for an owned release when offline', async ({ page, context }) => {
    await page.goto('/release/4688671')
    await page.getByRole('button', { name: 'Dodaj do kolekcji' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Dodaj do kolekcji' }).click()
    await expect(page.getByTestId('owned-copies')).toBeVisible()
    await waitForServiceWorker(page)

    await context.setOffline(true)
    await page.getByRole('navigation', { name: 'Główna nawigacja' }).getByRole('link', { name: 'Kolekcja' }).click()
    await page.goBack()
    await expect(page.getByRole('heading', { level: 2, name: 'HAOS' })).toBeVisible()
    await expect(page.getByTestId('tracklist')).toBeVisible()
    await expect(page.getByTestId('market')).toContainText('Najniższa oferta')
    await context.setOffline(false)
  })

  test('reports unknown releases', async ({ page }) => {
    await page.goto('/release/1')
    await expect(page.getByText('Nie znaleziono wydania.')).toBeVisible()
  })
})
