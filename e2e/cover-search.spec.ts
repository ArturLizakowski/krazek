import { fileURLToPath } from 'node:url'
import { expect, test, waitForServiceWorker } from './fixtures'

const COVER = fileURLToPath(new URL('./assets/cover.jpg', import.meta.url))

test.describe('cover photo', () => {
  test('compresses the photo to max 1024 px and lists candidates', async ({ page }) => {
    await page.goto('/scan/cover')
    await page.getByText('CD', { exact: true }).click()
    await page.getByTestId('cover-gallery-input').setInputFiles(COVER)

    const preview = page.getByTestId('cover-preview')
    await expect(preview).toBeVisible()
    // 2400×1800 source → 1024×768.
    await expect(preview).toHaveAttribute('data-width', '1024')
    await expect(preview).toHaveAttribute('data-height', '768')

    await expect(page.getByTestId('identification')).toContainText('Pewność: 86%')
    const rows = page.getByTestId('release-row')
    await expect(rows.first()).toBeVisible()
    expect(await rows.count()).toBeLessThanOrEqual(5)
    await rows.first().click()
    await expect(page).toHaveURL(/\/release\/\d+/)
  })

  test('offers manual search when nothing matches', async ({ page }) => {
    await page.goto('/scan/cover')
    await page.getByText('Kaseta', { exact: true }).click()
    await page.getByTestId('cover-camera-input').setInputFiles(COVER)
    await expect(page.getByText('Nic nie pasuje')).toBeVisible()
    await page.getByRole('link', { name: 'Szukaj ręcznie' }).click()
    await expect(page).toHaveURL(/\/search\?format=cassette/)
    await expect(page.getByLabel('Format')).toHaveValue('cassette')
  })

  test('disables photo buttons offline', async ({ page, context }) => {
    await page.goto('/scan/cover')
    await waitForServiceWorker(page)
    await expect(page.getByRole('button', { name: 'Zrób zdjęcie' })).toBeEnabled()
    await context.setOffline(true)
    await expect(page.getByRole('button', { name: 'Zrób zdjęcie' })).toBeDisabled()
    await expect(page.getByText('Brak połączenia', { exact: true })).toBeVisible()
    await context.setOffline(false)
  })
})

test.describe('manual search', () => {
  test('requires at least one field', async ({ page }) => {
    await page.goto('/search')
    await expect(page.getByText('Wpisz wykonawcę, tytuł lub numer katalogowy')).toBeVisible()
    await page.getByRole('button', { name: 'Szukaj', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('Wypełnij co najmniej jedno pole.')
  })

  test('finds releases by artist without diacritics and opens one', async ({ page }) => {
    await page.goto('/search')
    await page.getByLabel('Wykonawca').fill('keke')
    await page.getByRole('button', { name: 'Szukaj', exact: true }).click()
    await expect(page).toHaveURL(/artist=keke/)
    await expect(page.getByText('Takie Rzeczy')).toBeVisible()
    await page.getByText('Takie Rzeczy').click()
    await expect(page).toHaveURL(/\/release\/9372284/)
  })

  test('shows an empty state for unknown releases', async ({ page }) => {
    await page.goto('/search?title=zzzzzz')
    await expect(page.getByText('Brak wyników')).toBeVisible()
  })

  test('keeps the query in the URL (prefilled from the cover flow)', async ({ page }) => {
    await page.goto('/search?artist=Kali&title=V8T&format=vinyl')
    await expect(page.getByLabel('Wykonawca')).toHaveValue('Kali')
    await expect(page.getByTestId('release-row')).toHaveCount(1)
  })
})
