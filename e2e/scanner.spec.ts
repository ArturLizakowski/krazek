import { expect, test, waitForServiceWorker } from './fixtures'

test.describe('barcode scanner', () => {
  test('reads an EAN-13 from the (fake) camera and opens the release', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright WebKit has no fake camera')
    await page.goto('/scan')
    await page.getByRole('button', { name: 'Włącz aparat' }).click()
    await expect(page.getByTestId('scan-status')).toContainText(/Szukam kodu|Przygotowuję|Znaleziono/)
    // Single Discogs match → straight to the release page.
    await expect(page).toHaveURL(/\/release\/24909491/, { timeout: 20_000 })
  })

  test('remembers the camera permission and starts automatically next time', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright WebKit has no fake camera')
    await page.goto('/scan')
    await page.getByRole('button', { name: 'Włącz aparat' }).click()
    await expect(page).toHaveURL(/\/release\//, { timeout: 20_000 })
    await page.goto('/scan')
    await expect(page).toHaveURL(/\/release\//, { timeout: 20_000 })
  })

  test('shows a clear message and manual entry when camera access is denied', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError')),
        },
      })
    })
    await page.goto('/scan')
    await page.getByRole('button', { name: 'Włącz aparat' }).click()
    await expect(page.getByText('Brak dostępu do aparatu')).toBeVisible()
    await expect(page.getByLabel('Kod kreskowy (EAN lub UPC)')).toBeVisible()
  })

  test('validates a manually entered barcode and looks it up', async ({ page }) => {
    await page.goto('/scan')
    await page.getByRole('button', { name: 'Wpisz kod ręcznie' }).click()
    const input = page.getByLabel('Kod kreskowy (EAN lub UPC)')
    await input.fill('5902898173315')
    await page.getByRole('button', { name: 'Szukaj kodu' }).click()
    await expect(page.getByRole('alert')).toContainText('To nie jest poprawny kod')
    await input.fill('5 902898 173314')
    await page.getByRole('button', { name: 'Szukaj kodu' }).click()
    await expect(page).toHaveURL(/\/release\/24909491/)
  })

  test('offers alternatives when the barcode is unknown', async ({ page }) => {
    await page.goto('/scan/results?barcode=5901234123457')
    await expect(page.getByText('Nie znaleziono wydania')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Zrób zdjęcie okładki' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Szukaj ręcznie' })).toBeVisible()
    // Demo mode must not pretend Discogs was asked.
    await expect(page.getByText(/W trybie demo kod 5901234123457 jest sprawdzany tylko/)).toBeVisible()
    await expect(page.getByText('nie pasuje do żadnego wydania w Discogs')).toHaveCount(0)
  })

  test('explains demo mode and links to the Discogs setup steps', async ({ page }) => {
    await page.goto('/scan')
    const notice = page.getByTestId('demo-notice')
    await expect(notice).toContainText('Tryb demo')
    await notice.getByRole('link', { name: 'Jak połączyć z Discogs' }).click()
    await expect(page).toHaveURL(/\/settings#connection$/)
    await expect(page.getByTestId('demo-steps')).toContainText('npm run dev:full')
  })

  test('shows the offline state when there is no network', async ({ page, context, browserName }) => {
    if (browserName === 'webkit') {
      // Playwright's WebKit does not let the service worker serve code while the context is
      // offline, so the lazily loaded results screen cannot open. Chromium covers that path;
      // here we check the offline state of a screen that is already loaded.
      await page.goto('/scan/results?barcode=5901234123457')
      await expect(page.getByText('Nie znaleziono wydania')).toBeVisible()
      await context.setOffline(true)
      await expect(page.getByTestId('offline-banner')).toBeVisible()
      await expect(page.getByText('Brak połączenia', { exact: true })).toBeVisible()
      await context.setOffline(false)
      return
    }
    await page.goto('/scan')
    await waitForServiceWorker(page)
    await context.setOffline(true)
    await expect(page.getByTestId('offline-banner')).toBeVisible()
    await page.getByRole('button', { name: 'Wpisz kod ręcznie' }).click()
    await page.getByLabel('Kod kreskowy (EAN lub UPC)').fill('5902898173314')
    await page.getByRole('button', { name: 'Szukaj kodu' }).click()
    await expect(page.getByText('Brak połączenia', { exact: true })).toBeVisible()
    await context.setOffline(false)
  })
})
