import type { Env } from './env'

/** Small JSON cache abstraction with TTL, backed by memory, KV and/or the Cache API. */
export interface JsonCache {
  get<T>(key: string): Promise<T | undefined>
  put(key: string, value: unknown, ttlSeconds: number): Promise<void>
}

export class MemoryCache implements JsonCache {
  private readonly entries = new Map<string, { expires: number; value: unknown }>()

  constructor(
    private readonly maxEntries = 500,
    private readonly now: () => number = Date.now,
  ) {}

  async get<T>(key: string): Promise<T | undefined> {
    const entry = this.entries.get(key)
    if (!entry) return undefined
    if (entry.expires <= this.now()) {
      this.entries.delete(key)
      return undefined
    }
    // Refresh LRU position.
    this.entries.delete(key)
    this.entries.set(key, entry)
    return entry.value as T
  }

  async put(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    this.entries.delete(key)
    this.entries.set(key, { value, expires: this.now() + ttlSeconds * 1000 })
    while (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value!)
  }
}

export class KvCache implements JsonCache {
  constructor(private readonly kv: KVNamespace) {}

  async get<T>(key: string): Promise<T | undefined> {
    const value = await this.kv.get<T>(key, 'json')
    return value ?? undefined
  }

  async put(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    // KV requires a TTL of at least 60 s.
    await this.kv.put(key, JSON.stringify(value), { expirationTtl: Math.max(60, ttlSeconds) })
  }
}

/** Cloudflare edge cache. Works on custom domains; a no-op on *.workers.dev. */
export class EdgeCache implements JsonCache {
  constructor(private readonly cache: Cache) {}

  private request(key: string): Request {
    return new Request(`https://cache.krazek.internal/${encodeURIComponent(key)}`)
  }

  async get<T>(key: string): Promise<T | undefined> {
    const response = await this.cache.match(this.request(key))
    return response ? ((await response.json()) as T) : undefined
  }

  async put(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    const response = new Response(JSON.stringify(value), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${ttlSeconds}` },
    })
    await this.cache.put(this.request(key), response)
  }
}

/** Reads from the first layer that has the key; writes to all layers. Errors in a layer are ignored. */
export class TieredCache implements JsonCache {
  constructor(private readonly layers: JsonCache[]) {}

  async get<T>(key: string): Promise<T | undefined> {
    for (const layer of this.layers) {
      try {
        const value = await layer.get<T>(key)
        if (value !== undefined) return value
      } catch (error) {
        console.warn('Cache read failed', error)
      }
    }
    return undefined
  }

  async put(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    await Promise.all(
      this.layers.map((layer) => layer.put(key, value, ttlSeconds).catch((error) => console.warn('Cache write failed', error))),
    )
  }
}

const memory = new MemoryCache()

export function createCache(env: Env): JsonCache {
  const layers: JsonCache[] = [memory]
  if (env.CACHE_KV) layers.push(new KvCache(env.CACHE_KV))
  else if (typeof caches !== 'undefined' && 'default' in caches) layers.push(new EdgeCache((caches as CacheStorage & { default: Cache }).default))
  return new TieredCache(layers)
}
