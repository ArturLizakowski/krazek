/** Workers Rate Limiting binding (subset we use). */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>
}

export interface Env {
  /** Secret: Discogs personal access token. */
  DISCOGS_TOKEN?: string
  /** Secret: Anthropic API key for /identify. */
  ANTHROPIC_API_KEY?: string
  /** Comma-separated allowed origins for CORS. */
  ALLOWED_ORIGINS?: string
  CLAUDE_MODEL?: string
  DISCOGS_USER_AGENT?: string
  RL_GENERAL?: RateLimiter
  RL_IDENTIFY?: RateLimiter
  RL_IP?: RateLimiter
  CACHE_KV?: KVNamespace
}

export const API_VERSION = '0.1.0'
export const DEFAULT_USER_AGENT = 'Krazek/0.1 (+https://github.com/krazek-app)'
export const DEFAULT_CLAUDE_MODEL = 'claude-haiku-4-5'
