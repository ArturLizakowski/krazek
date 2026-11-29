/**
 * Pure helpers for scripts/deploy.mjs (kept separate so they can be unit-tested).
 */

/** Parses a .dev.vars / .env file: KEY=value lines, # comments, optional quotes. */
export function parseDotenv(text) {
  const vars = {}
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!match) continue
    vars[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return vars
}

/**
 * Discogs token as people paste it (bare, `Discogs token=…` or the whole curl example from the
 * Discogs developer page) -> the bare token, or '' for none / the YOUR_TOKEN placeholder.
 * Same rules as shared/discogsToken.ts (used by the Worker).
 */
export function cleanDiscogsToken(raw) {
  if (!raw) return ''
  const fromHeader = raw.match(/token\s*=\s*([A-Za-z0-9_-]+)/i)
  const token = (fromHeader ? fromHeader[1] : raw).trim().replace(/^(['"])(.*)\1$/, '$2').trim()
  if (!token || /^your_?token$/i.test(token) || /\s/.test(token)) return ''
  return token
}

/** The secrets the Worker needs, taken from .dev.vars; empty values are left out. */
export function pickSecrets(vars) {
  const secrets = {}
  const discogs = cleanDiscogsToken(vars.DISCOGS_TOKEN)
  if (discogs) secrets.DISCOGS_TOKEN = discogs
  if (vars.ANTHROPIC_API_KEY) secrets.ANTHROPIC_API_KEY = vars.ANTHROPIC_API_KEY.trim()
  return secrets
}

/** Parses a wrangler output file (one JSON object per line); ignores broken lines. */
export function parseWranglerOutput(text) {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .flatMap((line) => {
      try {
        return [JSON.parse(line)]
      } catch {
        return []
      }
    })
}

/** https URL of the Worker on workers.dev, from `wrangler deploy` output entries or plain log text. */
export function findWorkerUrl(entries, logText = '') {
  for (const entry of [...entries].reverse()) {
    if (entry.type !== 'deploy' || !Array.isArray(entry.targets)) continue
    const host = entry.targets.find((t) => typeof t === 'string' && /\.workers\.dev$/.test(t.replace(/^https?:\/\//, '')))
    if (host) return `https://${host.replace(/^https?:\/\//, '')}`
  }
  const match = logText.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i)
  return match ? match[0] : null
}

/** URL of a Pages deployment, from `wrangler pages deploy` output entries or plain log text. */
export function findPagesDeploymentUrl(entries, logText = '') {
  for (const entry of [...entries].reverse()) {
    if ((entry.type === 'pages-deploy-detailed' || entry.type === 'pages-deploy') && entry.url) return entry.url
  }
  const match = logText.match(/https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.pages\.dev/i)
  return match ? match[0] : null
}

/**
 * Production hostname of a Pages project from one of its deployment URLs:
 * https://3f2a1b.krazek.pages.dev -> krazek.pages.dev (also for aliases like main.krazek.pages.dev).
 */
export function pagesProductionHost(deploymentUrl) {
  const host = new URL(deploymentUrl).hostname
  const parts = host.split('.')
  // <deployment>.<project>.pages.dev
  return parts.length > 3 ? parts.slice(-3).join('.') : host
}

/**
 * Adds origins to ALLOWED_ORIGINS in wrangler.toml, keeping existing entries and not duplicating.
 * Returns the new file text.
 */
export function withOrigins(tomlText, origins) {
  const re = /^(ALLOWED_ORIGINS\s*=\s*")([^"]*)(")/m
  const match = tomlText.match(re)
  if (!match) throw new Error('ALLOWED_ORIGINS not found in wrangler.toml')
  const current = match[2]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const merged = [...current, ...origins.filter((o) => !current.includes(o))]
  return tomlText.replace(re, `$1${merged.join(',')}$3`)
}

/** Adds a Cloudflare Pages project (production + preview deployments) to ALLOWED_ORIGINS. */
export function withAllowedOrigins(tomlText, pagesHost) {
  return withOrigins(tomlText, [`https://${pagesHost}`, `https://*.${pagesHost}`])
}

/**
 * GitHub Pages address of a repository from its git remote URL
 * (https://github.com/Owner/repo.git or git@github.com:Owner/repo.git), or null for other hosts.
 */
export function githubPagesFromRemote(remoteUrl) {
  const match = remoteUrl.trim().match(/github\.com[/:]([^/]+)\/([^/]+?)(?:\.git)?\/?$/i)
  if (!match) return null
  const owner = match[1].toLowerCase()
  const repo = match[2]
  const origin = `https://${owner}.github.io`
  const url = repo.toLowerCase() === `${owner}.github.io` ? `${origin}/` : `${origin}/${repo}/`
  return { origin, url, owner: match[1], repo }
}
