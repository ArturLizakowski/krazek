import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

/**
 * Public path the app is served from: "/" for Cloudflare Pages and local development,
 * "/krazek/" for GitHub Pages (https://<user>.github.io/krazek/). Set with VITE_BASE.
 */
function basePath(value: string | undefined): string {
  const trimmed = (value ?? '/').trim().replace(/^\/*/, '/').replace(/\/*$/, '/')
  return trimmed === '//' ? '/' : trimmed
}
const base = basePath(process.env.VITE_BASE)

// https://vite.dev/config/
export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: base,
        name: 'Krążek – katalog płyt',
        short_name: 'Krążek',
        description: 'Skanuj i kataloguj płyty winylowe, CD i kasety.',
        lang: 'pl',
        dir: 'ltr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f6f1ea',
        theme_color: '#f6f1ea',
        categories: ['music', 'utilities'],
        icons: [
          // Relative to the manifest, so they work under any base path.
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,wasm,webmanifest}'],
        // The zxing WASM binary is ~1 MB; precache it so the scanner works offline.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [new RegExp(`^${base}api/`)],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Cover art from Discogs: cache-first so the collection shows covers offline.
            urlPattern: ({ url }) => url.hostname === 'i.discogs.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'covers',
              expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 180 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: { host: true },
  preview: { host: true },
})
