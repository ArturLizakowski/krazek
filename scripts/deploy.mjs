#!/usr/bin/env node
/**
 * One-command deployment to Cloudflare (Worker + Pages), for macOS, Linux and Windows.
 *
 *   npm run deploy
 *
 * 1. Logs in to Cloudflare (opens the browser) if needed.
 * 2. Deploys the Worker (api/) and uploads its secrets from api/.dev.vars
 *    (or asks for the Discogs token).
 * 3. Builds the app against the Worker URL and deploys it to Cloudflare Pages.
 * 4. Allows the Pages domain in the Worker's CORS list and redeploys the Worker.
 * 5. Checks that the API, the manifest and the service worker answer.
 *
 *   npm run deploy:api      (= --api-only) backend only, for a frontend hosted on GitHub Pages:
 *                           logs in, deploys the Worker with its secrets, makes sure the GitHub Pages
 *                           origin is in ALLOWED_ORIGINS and prints the value for the VITE_API_URL variable.
 *
 * Safe to run again: every step is idempotent.
 * Env overrides: KRAZEK_PAGES_PROJECT (default "krazek"), KRAZEK_WRANGLER (default "npx wrangler"),
 * CLOUDFLARE_ACCOUNT_ID (skip the account question when you have several), KRAZEK_VERIFY_ATTEMPTS (default 12).
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import {
  githubPagesFromRemote,
  withOrigins,
  findPagesDeploymentUrl,
  findWorkerUrl,
  pagesProductionHost,
  parseDotenv,
  parseWranglerOutput,
  pickSecrets,
  withAllowedOrigins,
} from './deploy-lib.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const apiDir = join(root, 'api')
const tomlPath = join(apiDir, 'wrangler.toml')
const devVarsPath = join(apiDir, '.dev.vars')
const WRANGLER = process.env.KRAZEK_WRANGLER ?? 'npx wrangler'
const PROJECT = process.env.KRAZEK_PAGES_PROJECT ?? 'krazek'
const API_ONLY = process.argv.includes('--api-only')
const env = { ...process.env }
const scratch = mkdtempSync(join(tmpdir(), 'krazek-deploy-'))

const bold = (s) => `\x1b[1m${s}\x1b[0m`
const green = (s) => `\x1b[32m${s}\x1b[0m`
const yellow = (s) => `\x1b[33m${s}\x1b[0m`
const red = (s) => `\x1b[31m${s}\x1b[0m`
let stepNo = 0
const TOTAL_STEPS = API_ONLY ? 5 : 7
const step = (title) => console.log(`\n${bold(`[${++stepNo}/${TOTAL_STEPS}] ${title}`)}`)

class DeployError extends Error {}

/**
 * Runs a shell command. `capture` pipes stdout/stderr (still echoed) so the text can be parsed;
 * otherwise the command is fully interactive (prompts, browser login).
 */
function run(command, { cwd = root, capture = false, echo = true, extraEnv = {} } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, {
      cwd,
      shell: true,
      env: { ...env, ...extraEnv },
      stdio: capture ? ['inherit', 'pipe', 'pipe'] : 'inherit',
    })
    let output = ''
    if (capture) {
      child.stdout.on('data', (d) => {
        output += d
        if (echo) process.stdout.write(d)
      })
      child.stderr.on('data', (d) => {
        output += d
        if (echo) process.stderr.write(d)
      })
    }
    child.on('close', (code) => resolve({ code: code ?? 1, output }))
  })
}

/** Runs wrangler with an output file and returns its parsed entries. */
async function wranglerWithOutput(args, options = {}) {
  const outFile = join(scratch, `out-${Date.now()}.ndjson`)
  const result = await run(`${WRANGLER} ${args}`, {
    ...options,
    extraEnv: { WRANGLER_OUTPUT_FILE_PATH: outFile, ...options.extraEnv },
  })
  const entries = existsSync(outFile) ? parseWranglerOutput(readFileSync(outFile, 'utf8')) : []
  return { ...result, entries }
}

function ask(question, { secret = false } = {}) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (secret) {
      // Echo "*" instead of the typed characters.
      rl._writeToOutput = (text) => {
        if (text.includes(question)) rl.output.write(text)
        else rl.output.write(text.replace(/[^\r\n]/g, '*'))
      }
    }
    rl.question(question, (answer) => {
      rl.close()
      if (secret) process.stdout.write('\n')
      resolve(answer.trim())
    })
  })
}

const VERIFY_ATTEMPTS = Number(process.env.KRAZEK_VERIFY_ATTEMPTS ?? 12)

async function waitFor(label, check, { attempts = VERIFY_ATTEMPTS, delayMs = 5000 } = {}) {
  for (let i = 1; i <= attempts; i++) {
    try {
      const detail = await check()
      console.log(`  ${green('✓')} ${label}${detail ? ` — ${detail}` : ''}`)
      return true
    } catch (error) {
      if (i === attempts) {
        console.log(`  ${red('✗')} ${label} — ${error instanceof Error ? error.message : error}`)
        return false
      }
      await new Promise((r) => setTimeout(r, delayMs))
    }
  }
  return false
}

async function main() {
  console.log(bold(API_ONLY ? 'Krążek — wdrożenie backendu (Cloudflare Worker)' : 'Krążek — wdrożenie na Cloudflare (Worker + Pages)'))

  // 1. Login
  step('Logowanie do Cloudflare')
  let who = await run(`${WRANGLER} whoami --json`, { capture: true, echo: false })
  if (who.code !== 0) {
    console.log('Nie jesteś zalogowany — otwieram przeglądarkę (zaloguj się lub załóż darmowe konto).')
    const login = await run(`${WRANGLER} login`)
    if (login.code !== 0) throw new DeployError('Logowanie nie powiodło się.')
    who = await run(`${WRANGLER} whoami --json`, { capture: true, echo: false })
    if (who.code !== 0) throw new DeployError('Nadal brak logowania do Cloudflare.')
  }
  const user = JSON.parse(who.output.slice(who.output.indexOf('{'), who.output.lastIndexOf('}') + 1))
  const accounts = Array.isArray(user.accounts) ? user.accounts : []
  if (!env.CLOUDFLARE_ACCOUNT_ID && accounts.length > 1) {
    console.log('Masz kilka kont Cloudflare:')
    accounts.forEach((a, i) => console.log(`  ${i + 1}. ${a.name} (${a.id})`))
    const choice = Number(await ask('Numer konta do wdrożenia: '))
    const account = accounts[choice - 1]
    if (!account) throw new DeployError('Nieprawidłowy numer konta.')
    env.CLOUDFLARE_ACCOUNT_ID = account.id
  } else if (accounts.length === 1) {
    env.CLOUDFLARE_ACCOUNT_ID ??= accounts[0].id
  }
  console.log(`  ${green('✓')} ${user.email ?? 'zalogowano'}`)

  // 2. Secrets (read now, uploaded after the Worker exists)
  step('Klucze API')
  const secrets = existsSync(devVarsPath) ? pickSecrets(parseDotenv(readFileSync(devVarsPath, 'utf8'))) : {}
  if (secrets.DISCOGS_TOKEN) {
    console.log(`  ${green('✓')} token Discogs z api/.dev.vars`)
  } else {
    console.log('Brak tokenu Discogs w api/.dev.vars. Utwórz go: discogs.com → Settings → Developers → Generate new token.')
    const token = await ask('Wklej token Discogs (Enter = pomiń, aplikacja nie znajdzie płyt): ', { secret: true })
    if (token) secrets.DISCOGS_TOKEN = token
  }
  console.log(
    secrets.ANTHROPIC_API_KEY
      ? `  ${green('✓')} klucz Anthropic z api/.dev.vars`
      : `  ${yellow('!')} brak ANTHROPIC_API_KEY — rozpoznawanie okładek będzie wyłączone (możesz dodać później)`,
  )

  // 3. Worker
  step('Backend (Cloudflare Worker)')
  const deploy = await wranglerWithOutput('deploy', { cwd: apiDir })
  if (deploy.code !== 0) throw new DeployError('Wdrożenie Workera nie powiodło się (szczegóły powyżej).')
  let workerUrl = findWorkerUrl(deploy.entries)
  if (!workerUrl) workerUrl = (await ask('Wklej adres Workera wypisany powyżej (https://…workers.dev): ')).replace(/\/+$/, '')
  if (!/^https:\/\/[^/]+$/.test(workerUrl)) throw new DeployError(`Nieprawidłowy adres Workera: ${workerUrl}`)
  console.log(`  ${green('✓')} ${workerUrl}`)

  if (Object.keys(secrets).length > 0) {
    const secretsFile = join(scratch, 'secrets.json')
    writeFileSync(secretsFile, JSON.stringify(secrets), { mode: 0o600 })
    try {
      const put = await run(`${WRANGLER} secret bulk "${secretsFile}"`, { cwd: apiDir })
      if (put.code !== 0) throw new DeployError('Nie udało się zapisać kluczy w Workerze.')
    } finally {
      rmSync(secretsFile, { force: true })
    }
    console.log(`  ${green('✓')} klucze zapisane jako sekrety Workera: ${Object.keys(secrets).join(', ')}`)
  }

  if (API_ONLY) return finishApiOnly(workerUrl)

  // 4. Frontend build
  step('Budowanie aplikacji')
  const build = await run('npm run build', { extraEnv: { VITE_API_URL: workerUrl } })
  if (build.code !== 0) throw new DeployError('Build nie powiódł się.')

  // 5. Pages
  step('Frontend (Cloudflare Pages)')
  const create = await run(`${WRANGLER} pages project create ${PROJECT} --production-branch main`, { capture: true })
  if (create.code !== 0 && !/already exists/i.test(create.output)) {
    throw new DeployError(`Nie udało się utworzyć projektu Pages „${PROJECT}”.`)
  }
  const pages = await wranglerWithOutput(
    `pages deploy dist --project-name ${PROJECT} --branch main --commit-dirty=true`,
    { capture: true },
  )
  if (pages.code !== 0) throw new DeployError('Wdrożenie na Pages nie powiodło się.')
  const deploymentUrl = findPagesDeploymentUrl(pages.entries, pages.output)
  if (!deploymentUrl) throw new DeployError('Nie znalazłem adresu wdrożenia Pages w odpowiedzi wranglera.')
  const pagesHost = pagesProductionHost(deploymentUrl)
  const appUrl = `https://${pagesHost}`
  console.log(`  ${green('✓')} ${appUrl}`)

  // 6. CORS
  step('Zezwolenie domeny aplikacji w backendzie (CORS)')
  const toml = readFileSync(tomlPath, 'utf8')
  const updated = withAllowedOrigins(toml, pagesHost)
  if (updated !== toml) {
    writeFileSync(tomlPath, updated)
    console.log(`  dodano ${appUrl} do ALLOWED_ORIGINS w api/wrangler.toml — ponowne wdrożenie Workera`)
    const redeploy = await run(`${WRANGLER} deploy`, { cwd: apiDir })
    if (redeploy.code !== 0) throw new DeployError('Ponowne wdrożenie Workera nie powiodło się.')
  } else {
    console.log(`  ${green('✓')} ${appUrl} jest już na liście`)
  }

  // 7. Verification
  step('Sprawdzanie (nowa domena może potrzebować minuty)')
  const okApi = await waitFor('API /health', async () => {
    const res = await fetch(`${workerUrl}/health`, { headers: { Origin: appUrl } })
    if (res.status === 403) throw new Error('CORS odrzuca domenę aplikacji')
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const body = await res.json()
    if (!body.services?.discogs) return yellow('działa, ale bez tokenu Discogs')
    return `wersja ${body.version}, Discogs ✓, okładki ${body.services.vision ? '✓' : '—'}`
  })
  const okApp = await waitFor('aplikacja', async () => {
    const res = await fetch(appUrl)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return appUrl
  })
  const okManifest = await waitFor('manifest', async () => {
    const res = await fetch(`${appUrl}/manifest.webmanifest`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const manifest = await res.json()
    if (manifest.display !== 'standalone') throw new Error(`display = ${manifest.display}`)
    return `display: standalone, ${manifest.icons?.length ?? 0} ikon`
  })
  const okSw = await waitFor('service worker', async () => {
    const res = await fetch(`${appUrl}/sw.js`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return 'sw.js'
  })

  const allOk = okApi && okApp && okManifest && okSw
  console.log(`\n${bold(allOk ? green('Gotowe!') : yellow('Wdrożone, ale nie wszystkie testy przeszły — szczegóły powyżej.'))}`)
  console.log(`\n  Aplikacja: ${bold(appUrl)}`)
  console.log(`  Backend:   ${workerUrl}`)
  console.log(
    [
      '',
      '  Na iPhonie:',
      `  1. Otwórz ${appUrl} w Safari.`,
      '  2. Udostępnij (kwadrat ze strzałką) → „Do ekranu początkowego” → Dodaj.',
      '  3. Uruchom Krążka z ikony na ekranie początkowym.',
      '  4. Ustawienia → Importuj kolekcję z pliku CSV (plik z aplikacji Pliki / iCloud Drive).',
      '',
      '  Kolejne wdrożenia: znowu `npm run deploy`.',
      updated !== toml ? '  Zmieniono api/wrangler.toml (ALLOWED_ORIGINS) — zostaw tę zmianę.' : '',
    ].join('\n'),
  )
}

/** --api-only: CORS for GitHub Pages, health check and the value for the VITE_API_URL variable. */
async function finishApiOnly(workerUrl) {
  step('Zezwolenie GitHub Pages w backendzie (CORS)')
  const remote = await run('git remote get-url origin', { capture: true, echo: false })
  const pages = remote.code === 0 ? githubPagesFromRemote(remote.output) : null
  const toml = readFileSync(tomlPath, 'utf8')
  if (!pages) {
    console.log(`  ${yellow('!')} nie rozpoznano repozytorium GitHub (git remote) — sprawdź ALLOWED_ORIGINS w api/wrangler.toml ręcznie`)
  } else {
    const updated = withOrigins(toml, [pages.origin])
    if (updated !== toml) {
      writeFileSync(tomlPath, updated)
      console.log(`  dodano ${pages.origin} do ALLOWED_ORIGINS w api/wrangler.toml — ponowne wdrożenie Workera`)
      const redeploy = await run(`${WRANGLER} deploy`, { cwd: apiDir })
      if (redeploy.code !== 0) throw new DeployError('Ponowne wdrożenie Workera nie powiodło się.')
    } else {
      console.log(`  ${green('✓')} ${pages.origin} jest już na liście`)
    }
  }

  step('Sprawdzanie')
  const origin = pages?.origin ?? 'http://localhost:5173'
  const ok = await waitFor('API /health', async () => {
    const res = await fetch(`${workerUrl}/health`, { headers: { Origin: origin } })
    if (res.status === 403) throw new Error(`CORS odrzuca ${origin}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const body = await res.json()
    if (!body.services?.discogs) return yellow('działa, ale bez tokenu Discogs')
    return `wersja ${body.version}, Discogs ✓, okładki ${body.services.vision ? '✓' : '—'}`
  })

  const repoSettings = pages ? `https://github.com/${pages.owner}/${pages.repo}/settings/variables/actions` : 'GitHub → Settings → Secrets and variables → Actions → Variables'
  console.log(`\n${bold(ok ? green('Backend gotowy!') : yellow('Backend wdrożony, ale test /health nie przeszedł — szczegóły powyżej.'))}`)
  console.log(
    [
      '',
      `  Backend: ${bold(workerUrl)}`,
      '',
      '  Teraz połącz z nim aplikację na GitHub Pages:',
      `  1. Otwórz ${repoSettings}`,
      `  2. New repository variable → Name: VITE_API_URL, Value: ${workerUrl} → Add variable.`,
      `  3. Actions → ostatni przebieg „CI” → Re-run all jobs (albo wyślij dowolną zmianę: git push).`,
      pages ? `  4. Po kilku minutach aplikacja z backendem będzie pod ${bold(pages.url)}` : '',
      '',
      readFileSync(tomlPath, 'utf8') !== toml ? '  Zmieniono api/wrangler.toml (ALLOWED_ORIGINS) — zatwierdź tę zmianę w Git.' : '',
    ].join('\n'),
  )
}

main()
  .catch((error) => {
    console.error(`\n${red('Błąd:')} ${error instanceof DeployError ? error.message : error?.stack ?? error}`)
    process.exitCode = 1
  })
  .finally(() => rmSync(scratch, { recursive: true, force: true }))
