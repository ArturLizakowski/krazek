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

/**
 * Reads a value from the app's IndexedDB `settings` table, e.g. to wait until a setting
 * has really been written before reloading the page.
 */
export async function readSetting(page: Page, key: string): Promise<unknown> {
  return page.evaluate(
    (k) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('krazek')
        open.addEventListener('error', () => reject(open.error))
        open.addEventListener('success', () => {
          const db = open.result
          const request = db.transaction('settings').objectStore('settings').get(k)
          request.addEventListener('success', () => {
            resolve((request.result as { value?: unknown } | undefined)?.value)
            db.close()
          })
          request.addEventListener('error', () => {
            reject(request.error)
            db.close()
          })
        })
      }),
    key,
  )
}
