/** CORS: only explicitly configured frontend origins may call the API from a browser. */

export function parseOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

/** Exact match, or a wildcard subdomain pattern such as "https://*.krazek.pages.dev". */
export function isOriginAllowed(origin: string, allowed: string[]): boolean {
  const normalized = origin.replace(/\/+$/, '')
  return allowed.some((pattern) => {
    if (!pattern.includes('*')) return pattern === normalized
    const match = pattern.match(/^(https?):\/\/\*\.(.+)$/)
    if (!match) return false
    const [, scheme, suffix] = match
    try {
      const url = new URL(normalized)
      return url.protocol === `${scheme}:` && url.hostname.endsWith(`.${suffix}`) && !url.port
    } catch {
      return false
    }
  })
}

export function applyCors(response: Response, origin: string): Response {
  const headers = new Headers(response.headers)
  headers.set('Access-Control-Allow-Origin', origin)
  headers.set('Access-Control-Expose-Headers', 'Retry-After')
  headers.append('Vary', 'Origin')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

export function preflightResponse(origin: string): Response {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Device-Id, Accept',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    },
  })
}
