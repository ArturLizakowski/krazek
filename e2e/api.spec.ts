import { expect, test } from './fixtures'

test.describe('API layer', () => {
  test('runs in demo mode without a configured API and the mock answers health checks', async ({ page }) => {
    await page.goto('/settings')
    await expect(page.getByTestId('api-mode')).toContainText('Tryb demo')
    await page.getByRole('button', { name: 'Sprawdź połączenie' }).click()
    await expect(page.getByText('Serwer działa (wersja mock).')).toBeVisible()
  })

  test('switches to a live API when an address is saved and reports connection errors', async ({ page }) => {
    await page.route('https://api.invalid.test/**', (route) => route.abort('connectionrefused'))
    await page.goto('/settings')
    await page.getByLabel('Adres API').fill('https://api.invalid.test')
    await page.getByRole('button', { name: 'Zapisz' }).click()
    await expect(page.getByTestId('api-mode')).toContainText('https://api.invalid.test')
    await page.getByRole('button', { name: 'Sprawdź połączenie' }).click()
    await expect(page.getByText(/Brak połączenia: Nie udało się połączyć z serwerem/)).toBeVisible()
  })

  test('rejects an invalid API address', async ({ page }) => {
    await page.goto('/settings')
    await page.getByLabel('Adres API').fill('not a url')
    await page.getByRole('button', { name: 'Zapisz' }).click()
    await expect(page.getByText('Podaj pełny adres zaczynający się od https:// lub http://')).toBeVisible()
  })

  test('explains that a Discogs address does not belong in the API field', async ({ page }) => {
    await page.goto('/settings')
    await page.getByLabel('Adres API').fill('https://api.discogs.com/oauth/identity')
    await page.getByRole('button', { name: 'Zapisz' }).click()
    await expect(page.getByText(/To adres Discogs/)).toBeVisible()
    await expect(page.getByTestId('api-mode')).toContainText('Tryb demo')
  })
})
