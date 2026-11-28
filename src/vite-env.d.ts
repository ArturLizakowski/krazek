/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the Cloudflare Worker API. Empty = demo mode with mock data. */
  readonly VITE_API_URL?: string
  /** Simulated latency of the mock API in milliseconds. */
  readonly VITE_MOCK_LATENCY_MS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare const __APP_VERSION__: string
