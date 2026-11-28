import type { Env, RateLimiter } from './env'
import { HttpError } from './http'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function clientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') ?? request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ?? 'unknown'
}

/** Rate-limit key: the app's random device id, or the client IP when it is missing/invalid. */
export function deviceKey(request: Request): string {
  const id = request.headers.get('X-Device-Id')?.trim()
  return id && UUID_RE.test(id) ? `dev:${id.toLowerCase()}` : `ip:${clientIp(request)}`
}

/**
 * Fixed-window limiter kept in isolate memory. Used when the Workers Rate Limiting
 * binding is unavailable (unit tests, some local setups). Not shared between isolates.
 */
export class MemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { start: number; count: number }>()

  constructor(
    private readonly max: number,
    private readonly periodMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  async limit({ key }: { key: string }): Promise<{ success: boolean }> {
    const now = this.now()
    const window = this.windows.get(key)
    if (!window || now - window.start >= this.periodMs) {
      this.windows.set(key, { start: now, count: 1 })
      if (this.windows.size > 10_000) this.windows.delete(this.windows.keys().next().value!)
      return { success: true }
    }
    window.count++
    return { success: window.count <= this.max }
  }
}

const fallbacks = {
  general: new MemoryRateLimiter(60, 60_000),
  identify: new MemoryRateLimiter(6, 60_000),
  ip: new MemoryRateLimiter(300, 60_000),
}

export type LimitKind = keyof typeof fallbacks

export interface Limiters {
  general: RateLimiter
  identify: RateLimiter
  ip: RateLimiter
}

export function limitersFromEnv(env: Env): Limiters {
  return {
    general: env.RL_GENERAL ?? fallbacks.general,
    identify: env.RL_IDENTIFY ?? fallbacks.identify,
    ip: env.RL_IP ?? fallbacks.ip,
  }
}

/** Throws 429 when any of the given limits is exceeded. */
export async function enforceLimits(request: Request, limiters: Limiters, kinds: LimitKind[]): Promise<void> {
  const device = deviceKey(request)
  const checks = kinds.map((kind) =>
    limiters[kind].limit({ key: kind === 'ip' ? `ip:${clientIp(request)}` : `${kind}:${device}` }),
  )
  const results = await Promise.all(checks)
  if (results.some((r) => !r.success)) {
    throw new HttpError(429, 'rate_limited', 'Too many requests, slow down', 60)
  }
}
