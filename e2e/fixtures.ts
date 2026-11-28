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
