import { test as base, expect, type Page } from '@playwright/test'

/**
 * Onboarding is only shown when the app opens at "/" (the PWA start_url),
 * so tests that navigate straight to a screen skip it naturally.
 */
export const test = base

export { expect }

/** Waits until the app has rendered its shell (settings loaded from IndexedDB). */
export async function waitForApp(page: Page) {
  await expect(page.getByRole('navigation')).toBeVisible()
}

/**
 * Waits until the service worker controls the page (reloading once if needed), so that
 * lazily loaded screens are served from the precache when the test goes offline.
 */
export async function waitForServiceWorker(page: Page) {
  const controlled = await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    return Boolean(navigator.serviceWorker.controller)
  })
  if (!controlled) {
    await page.reload()
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
      if (navigator.serviceWorker.controller) return
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true })
        setTimeout(resolve, 5000)
      })
    })
  }
}
