#!/usr/bin/env node
/**
 * Runs the whole app locally with one command (macOS, Linux and Windows):
 *   - Cloudflare Worker via `wrangler dev` on http://localhost:8787
 *   - Vite dev server on http://localhost:5173, pointed at that Worker
 *
 * Usage: npm run dev:full
 * Requires api/.dev.vars with DISCOGS_TOKEN (ANTHROPIC_API_KEY is optional:
 * without it everything works except cover recognition).
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const devVarsPath = fileURLToPath(new URL('../api/.dev.vars', import.meta.url))
const API_URL = 'http://localhost:8787'
const isWindows = process.platform === 'win32'

/** Minimal .dev.vars reader (KEY=value lines, # comments, optional quotes). */
function readDevVars(path) {
  if (!existsSync(path)) return null
  const vars = {}
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!match) continue
    vars[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return vars
}

/** Same rules as shared/discogsToken.ts: bare token from a pasted header/curl example, '' if none. */
function cleanDiscogsToken(raw) {
  if (!raw) return ''
  const fromHeader = raw.match(/token\s*=\s*([A-Za-z0-9_-]+)/i)
  const token = (fromHeader ? fromHeader[1] : raw).trim().replace(/^(['"])(.*)\1$/, '$2').trim()
  if (!token || /^your_?token$/i.test(token) || /\s/.test(token)) return ''
  return token
}

const vars = readDevVars(devVarsPath)
const discogsToken = cleanDiscogsToken(vars?.DISCOGS_TOKEN)
if (vars?.DISCOGS_TOKEN && !discogsToken) {
  console.error(
    [
      '',
      '  DISCOGS_TOKEN in api/.dev.vars is not a token (it looks like the curl example or YOUR_TOKEN).',
      '  On https://www.discogs.com/settings/developers copy only the long code shown as',
      '  "Your token" (letters and digits) and put it after DISCOGS_TOKEN= , e.g.',
      '',
      '    DISCOGS_TOKEN=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789',
      '',
    ].join('\n'),
  )
  process.exit(1)
}
if (vars?.DISCOGS_TOKEN && discogsToken !== vars.DISCOGS_TOKEN.trim()) {
  console.warn('[dev:full] DISCOGS_TOKEN contains more than the token (e.g. the curl example) – using only the token part.')
}
if (!vars || !discogsToken) {
  console.error(
    [
      '',
      '  Missing api/.dev.vars with DISCOGS_TOKEN.',
      '',
      '  1. Copy api/.dev.vars.example to api/.dev.vars',
      '  2. Paste your Discogs token (https://www.discogs.com/settings/developers)',
      '     and optionally ANTHROPIC_API_KEY (cover recognition).',
      '  3. Run: npm run dev:full',
      '',
      '  Without a token use demo mode instead: npm run dev',
      '',
    ].join('\n'),
  )
  process.exit(1)
}
if (!vars.ANTHROPIC_API_KEY) {
  console.warn('[dev:full] ANTHROPIC_API_KEY is empty – cover recognition will answer 503, everything else works.')
}

const COLORS = { api: '\x1b[35m', web: '\x1b[36m', reset: '\x1b[0m' }

/** Spawns an npm script and prefixes every output line with its name. */
function run(name, script, env = {}) {
  const child = spawn(`npm run ${script}`, {
    cwd: root,
    // `shell` is required to start npm.cmd on Windows (Node >= 20.12).
    shell: true,
    env: { ...process.env, FORCE_COLOR: '1', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    // Own process group on macOS/Linux, so the whole tree can be stopped at once.
    detached: !isWindows,
  })
  const prefix = `${COLORS[name]}[${name}]${COLORS.reset} `
  const forward = (stream, target) => {
    let buffer = ''
    stream.setEncoding('utf8')
    stream.on('data', (chunk) => {
      buffer += chunk
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) target.write(prefix + line + '\n')
    })
  }
  forward(child.stdout, process.stdout)
  forward(child.stderr, process.stderr)
  return child
}

/** Kills a child together with its own children (npm → node → wrangler/vite). */
function kill(child) {
  if (child.exitCode !== null || child.pid === undefined) return
  if (isWindows) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  else {
    try {
      process.kill(-child.pid, 'SIGTERM')
    } catch {
      child.kill('SIGTERM')
    }
  }
}

const api = run('api', 'api:dev')
const web = run('web', 'dev', { VITE_API_URL: API_URL })
const children = [api, web]

let stopping = false
function stop(code = 0) {
  if (stopping) return
  stopping = true
  children.forEach(kill)
  setTimeout(() => process.exit(code), 300)
}

for (const child of children) {
  child.on('exit', (code) => {
    if (!stopping) {
      console.error(`[dev:full] a process exited (code ${code ?? 'signal'}) – stopping the other one.`)
      stop(code ?? 1)
    }
  })
}
process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

console.log(`[dev:full] API ${API_URL} · app http://localhost:5173 (Ctrl+C stops both)`)
