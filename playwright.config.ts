import { defineConfig, devices, webkit } from '@playwright/test'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const fakeVideo = fileURLToPath(new URL('./e2e/.fixtures/barcode.y4m', import.meta.url))
const PORT = 4173

/** WebKit is optional locally (`npx playwright install webkit`); CI should always have it. */
function hasWebKit(): boolean {
  try {
    return existsSync(webkit.executablePath())
  } catch {
    return false
  }
}
const webkitAvailable = hasWebKit()
if (!webkitAvailable) {
  console.warn('[playwright] WebKit is not installed – skipping the webkit project. Run: npx playwright install webkit')
}

/**
 * E2E tests run against the production build (vite preview) in mock-API mode.
 * - chromium: desktop Chromium with a fake camera that "films" an EAN-13 barcode
 * - mobile-chromium: iPhone-sized viewport with touch, same fake camera
 * - webkit: Safari engine (needs `npx playwright install webkit`); camera tests are skipped there
 */
export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'pl-PL',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        permissions: ['camera'],
        launchOptions: {
          args: [
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            `--use-file-for-fake-video-capture=${fakeVideo}`,
          ],
        },
      },
    },
    {
      name: 'mobile-chromium',
      use: {
        ...devices['Pixel 7'],
        viewport: { width: 393, height: 852 },
        permissions: ['camera'],
        launchOptions: {
          args: [
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            `--use-file-for-fake-video-capture=${fakeVideo}`,
          ],
        },
      },
    },
    ...(webkitAvailable
      ? [
          {
            name: 'webkit',
            use: { ...devices['iPhone 15'] },
          },
        ]
      : []),
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { VITE_API_URL: '', VITE_MOCK_LATENCY_MS: '150' },
  },
})
