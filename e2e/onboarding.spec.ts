import { expect, readSetting, test } from './fixtures'

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'

test.describe('onboarding', () => {
  test('is shown on first start and only once', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/welcome/)
    await expect(page.getByRole('heading', { level: 1, name: 'Skanuj kod kreskowy' })).toBeVisible()
    await page.getByRole('button', { name: 'Dalej' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Albo zrób zdjęcie okładki' })).toBeVisible()
    await page.getByRole('button', { name: 'Dalej' }).click()
    await expect(page.getByText('Krok 3 z 3')).toBeVisible()
    await page.getByRole('button', { name: 'Zaczynamy' }).click()
    await expect(page).toHaveURL(/\/collection/)

    await page.goto('/')
    await expect(page).toHaveURL(/\/collection/)
  })

  test('can be skipped and replayed from settings', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Pomiń' }).click()
    await expect(page).toHaveURL(/\/collection/)
    await page.goto('/settings')
    await page.getByRole('button', { name: 'Pokaż wprowadzenie' }).click()
    await expect(page).toHaveURL(/\/welcome/)
  })

  test('offers the CSV import on the last step', async ({ page }) => {
    await page.goto('/welcome')
    await page.getByRole('button', { name: 'Dalej' }).click()
    await page.getByRole('button', { name: 'Dalej' }).click()
    await page.getByRole('link', { name: 'Mam już kolekcję w pliku CSV' }).click()
    await expect(page).toHaveURL(/\/settings#data/)
    await expect(page.getByRole('heading', { name: 'Dane i kopia zapasowa' })).toBeInViewport()
  })
})

test.describe('settings pages', () => {
  test('privacy policy and Discogs attribution', async ({ page }) => {
    await page.goto('/settings')
    await expect(page.getByText(/korzysta z API Discogs, ale nie jest powiązana z Discogs/).first()).toBeVisible()
    await page.getByRole('link', { name: 'Polityka prywatności' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Polityka prywatności' })).toBeVisible()
    await expect(page.getByText(/Nie używamy plików cookie/)).toBeVisible()
  })

  test('shows the version', async ({ page }) => {
    await page.goto('/settings')
    await expect(page.getByText(/Wersja \d+\.\d+\.\d+/)).toBeVisible()
  })
})

test.describe('install instructions on iPhone', () => {
  test.use({ userAgent: IPHONE_UA })

  test('banner and "Add to Home Screen" steps in Safari', async ({ page }) => {
    await page.goto('/collection')
    const banner = page.getByTestId('install-banner')
    await expect(banner).toBeVisible()
    await banner.getByRole('link', { name: 'Jak to zrobić?' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Dodaj do ekranu początkowego' })).toBeVisible()
    await expect(page.getByTestId('install-ios')).toContainText('Udostępnij')
    await expect(page.getByTestId('install-ios')).toContainText('Do ekranu początkowego')
  })

  test('the banner can be dismissed for good', async ({ page }) => {
    await page.goto('/collection')
    await page.getByRole('button', { name: 'Ukryj podpowiedź' }).click()
    await expect(page.getByTestId('install-banner')).toBeHidden()
    // The banner hides at once; the IndexedDB write follows a moment later (flaky in CI without this).
    await expect.poll(() => readSetting(page, 'installHintDismissed')).toBe(true)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Kolekcja' })).toBeVisible()
    await expect(page.getByTestId('install-banner')).toBeHidden()
  })
})
