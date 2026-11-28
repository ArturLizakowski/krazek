import { describe, expect, it } from 'vitest'
import {
  findPagesDeploymentUrl,
  findWorkerUrl,
  pagesProductionHost,
  parseDotenv,
  parseWranglerOutput,
  pickSecrets,
  withAllowedOrigins,
} from './deploy-lib.mjs'

describe('deploy helpers', () => {
  it('reads .dev.vars and keeps only non-empty Worker secrets', () => {
    const vars = parseDotenv('# comment\r\nDISCOGS_TOKEN="abc 123"\nANTHROPIC_API_KEY=\nOTHER=x\n')
    expect(vars).toEqual({ DISCOGS_TOKEN: 'abc 123', ANTHROPIC_API_KEY: '', OTHER: 'x' })
    expect(pickSecrets(vars)).toEqual({ DISCOGS_TOKEN: 'abc 123' })
  })

  it('finds the workers.dev URL in wrangler output entries, then in plain text', () => {
    const entries = parseWranglerOutput(
      '{"type":"wrangler-session","version":1}\nnot json\n{"type":"deploy","targets":["krazek-api.artur.workers.dev"]}\n',
    )
    expect(findWorkerUrl(entries)).toBe('https://krazek-api.artur.workers.dev')
    expect(findWorkerUrl([], 'Deployed krazek-api triggers\n  https://krazek-api.artur.workers.dev\n')).toBe(
      'https://krazek-api.artur.workers.dev',
    )
    expect(findWorkerUrl([{ type: 'deploy', targets: ['example.com/*'] }])).toBeNull()
  })

  it('derives the production Pages host from a deployment URL', () => {
    const entries = [{ type: 'pages-deploy-detailed', url: 'https://3f2a1b9c.krazek-7xk.pages.dev' }]
    const url = findPagesDeploymentUrl(entries)
    expect(url).toBe('https://3f2a1b9c.krazek-7xk.pages.dev')
    expect(pagesProductionHost(url)).toBe('krazek-7xk.pages.dev')
    expect(pagesProductionHost('https://krazek.pages.dev')).toBe('krazek.pages.dev')
    expect(findPagesDeploymentUrl([], '✨ Deployment complete! Take a peek over at https://ab12.krazek.pages.dev')).toBe(
      'https://ab12.krazek.pages.dev',
    )
  })

  it('adds the Pages origins to ALLOWED_ORIGINS once', () => {
    const toml = 'name = "x"\nALLOWED_ORIGINS = "http://localhost:5173,http://localhost:4173"\nOTHER = "y"\n'
    const once = withAllowedOrigins(toml, 'krazek.pages.dev')
    expect(once).toContain(
      'ALLOWED_ORIGINS = "http://localhost:5173,http://localhost:4173,https://krazek.pages.dev,https://*.krazek.pages.dev"',
    )
    expect(withAllowedOrigins(once, 'krazek.pages.dev')).toBe(once)
    expect(() => withAllowedOrigins('name = "x"', 'krazek.pages.dev')).toThrow()
  })
})
