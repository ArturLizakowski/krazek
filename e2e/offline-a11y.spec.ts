import AxeBuilder from '@axe-core/playwright'
import { fileURLToPath } from 'node:url'
import { expect, test, waitForServiceWorker } from './fixtures'

const CSV = fileURLToPath(new URL('./assets/collection-export.csv', import.meta.url))

test.describe('offline', () => {
  test('the installed app opens without network and shows the collection', async ({ page, context, browserName }) => {
    // In Playwright's WebKit a navigation while the context is offline fails with "internal error"
    // instead of reaching the service worker, so this can only be automated in Chromium.
    // On a real iPhone: install the app, turn on airplane mode, open it (DEPLOY.md §5.3).
    test.skip(browserName === 'webkit', 'Playwright WebKit cannot navigate offline through a service worker')
    await page.goto('/settings')
    await page.getByTestId('import-csv-input').setInputFiles(CSV)
    await expect(page.getByText(/Zaimportowano 7/)).toBeVisible()
    await waitForServiceWorker(page)

    await context.setOffline(true)
    await page.goto('/collection')
    await expect(page.getByRole('heading', { level: 1, name: 'Kolekcja' })).toBeVisible()
    await expect(page.getByTestId('offline-banner')).toBeVisible()
    await expect(page.getByTestId('collection-item')).toHaveCount(7)

    // Lazy-loaded screens are precached too.
    await page.getByRole('navigation', { name: 'Główna nawigacja' }).getByRole('link', { name: 'Skanuj' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Skanuj' })).toBeVisible()
    await page.getByRole('navigation', { name: 'Główna nawigacja' }).getByRole('link', { name: 'Ustawienia' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Ustawienia' })).toBeVisible()
    await context.setOffline(false)
  })
})

const SCREENS = ['/collection', '/scan', '/scan/cover', '/search?artist=keke', '/release/24909491', '/wishlist', '/settings', '/welcome', '/install']

test.describe('accessibility (axe, WCAG 2.1 AA)', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`main screens have no serious violations (${theme})`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === 'mobile-chromium', 'Same engine as the chromium project')
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
      for (const path of SCREENS) {
        await page.goto(path)
        await expect(page.locator('h1').first()).toBeVisible()
        await page.waitForTimeout(700) // let async data render
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
        const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
        expect(
          serious.map((v) => `${path}: ${v.id} – ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`),
        ).toEqual([])
      }
    })
  }

  test('controls are large enough to tap (≥ 44×44 px)', async ({ page }) => {
    await page.goto('/collection')
    const sizes = await page.locator('nav[aria-label="Główna nawigacja"] a, header button').evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect()
        return { w: Math.round(r.width), h: Math.round(r.height), text: el.textContent ?? el.getAttribute('aria-label') }
      }),
    )
    for (const size of sizes) {
      expect(size.w, String(size.text)).toBeGreaterThanOrEqual(44)
      expect(size.h, String(size.text)).toBeGreaterThanOrEqual(44)
    }
  })

  test('text scales with the browser font size (rem-based layout)', async ({ page }) => {
    await page.goto('/collection')
    const base = await page.locator('h1').evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
    await page.addStyleTag({ content: 'html { font-size: 150% !important; }' })
    const scaled = await page.locator('h1').evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
    expect(scaled).toBeGreaterThan(base * 1.4)
  })
})
