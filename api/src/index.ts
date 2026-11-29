import type { HealthResponse } from '../../shared/apiTypes'
import { createCache } from './cache'
import { applyCors, isOriginAllowed, parseOrigins, preflightResponse } from './cors'
import { API_VERSION, type Env } from './env'
import { handleIdentify, handleRelease, handleSearch, type Deps } from './handlers'
import { errorResponse, HttpError, json } from './http'
import { enforceLimits, limitersFromEnv, type Limiters } from './rateLimit'
import { cleanDiscogsToken } from '../../shared/discogsToken'

export interface HandleOptions {
  deps?: Partial<Deps>
  limiters?: Limiters
}

async function route(request: Request, env: Env, path: string, url: URL, deps: Deps, limiters: Limiters) {
  const method = request.method

  if (path === '/health') {
    if (method !== 'GET') throw new HttpError(405, 'bad_request', 'Method not allowed')
    const body: HealthResponse = {
      status: 'ok',
      version: API_VERSION,
      services: { discogs: Boolean(cleanDiscogsToken(env.DISCOGS_TOKEN)), vision: Boolean(env.ANTHROPIC_API_KEY) },
    }
    return json(body, { headers: { 'Cache-Control': 'no-store' } })
  }

  if (path === '/search') {
    if (method !== 'GET') throw new HttpError(405, 'bad_request', 'Method not allowed')
    await enforceLimits(request, limiters, ['ip', 'general'])
    return handleSearch(url, env, deps)
  }

  const releaseMatch = path.match(/^\/release\/([^/]+)$/)
  if (releaseMatch) {
    if (method !== 'GET') throw new HttpError(405, 'bad_request', 'Method not allowed')
    await enforceLimits(request, limiters, ['ip', 'general'])
    return handleRelease(releaseMatch[1]!, url, env, deps)
  }

  if (path === '/identify') {
    if (method !== 'POST') throw new HttpError(405, 'bad_request', 'Method not allowed')
    await enforceLimits(request, limiters, ['ip', 'general', 'identify'])
    return handleIdentify(request, env, deps)
  }

  throw new HttpError(404, 'not_found', 'Unknown endpoint')
}

export async function handle(request: Request, env: Env, options: HandleOptions = {}): Promise<Response> {
  const url = new URL(request.url)
  // The API may be mounted at the root of its own domain or under /api on the frontend's domain.
  const path = url.pathname.replace(/^\/api(?=\/|$)/, '').replace(/\/+$/, '') || '/'
  const origin = request.headers.get('Origin')
  const originAllowed = origin ? isOriginAllowed(origin, parseOrigins(env.ALLOWED_ORIGINS)) : false

  if (request.method === 'OPTIONS') {
    return origin && originAllowed ? preflightResponse(origin) : errorResponse(new HttpError(403, 'forbidden', 'Origin not allowed'))
  }

  const deps: Deps = {
    fetch: options.deps?.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args)),
    cache: options.deps?.cache ?? createCache(env),
  }

  let response: Response
  try {
    // Browsers always send Origin on cross-origin requests: reject unknown sites.
    if (origin && !originAllowed) throw new HttpError(403, 'forbidden', 'Origin not allowed')
    response = await route(request, env, path, url, deps, options.limiters ?? limitersFromEnv(env))
  } catch (error) {
    response = errorResponse(error)
  }
  return origin && originAllowed ? applyCors(response, origin) : response
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env)
  },
} satisfies ExportedHandler<Env>
