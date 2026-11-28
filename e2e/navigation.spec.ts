import { expect, test } from './fixtures'

test.describe('app shell', () => {
  test('bottom tabs navigate between the four sections', async ({ page }) => {
    await page.goto('/collection')
    const nav = page.getByRole('navigation', { name: 'Główna nawigacja' })
    await expect(nav).toBeVisible()

    await nav.getByRole('link', { name: 'Skanuj' }).click()
    await expect(page).toHaveURL(/\/scan/)
    await expect(page.getByRole('heading', { level: 1, name: 'Skanuj' })).toBeVisible()

    await nav.getByRole('link', { name: 'Lista życzeń' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Lista życzeń' })).toBeVisible()

    await nav.getByRole('link', { name: 'Ustawienia' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Ustawienia' })).toBeVisible()

    await nav.getByRole('link', { name: 'Kolekcja' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Kolekcja' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Kolekcja' })).toHaveAttribute('aria-current', 'page')
  })

  test('empty collection shows an empty state', async ({ page }) => {
    await page.goto('/collection')
    await expect(page.getByText('Kolekcja jest pusta')).toBeVisible()
  })

  test('switching language and theme in settings', async ({ page }) => {
    await page.goto('/settings')
    await page.getByLabel('Język').selectOption('en')
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
    await page.getByLabel('Theme').selectOption('dark')
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
    await expect(page.locator('html')).toHaveClass(/dark/)
  })

  test('serves a valid web app manifest', async ({ page, request }) => {
    await page.goto('/')
    const href = await page.locator('link[rel="manifest"]').getAttribute('href')
    expect(href).toBeTruthy()
    const manifest = await (await request.get(href!)).json()
    expect(manifest.display).toBe('standalone')
    expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/apple-touch-icon.png')
  })
})
