import { useState, type FormEvent } from 'react'
import { describeApiError } from '../../api'
import { useApi } from '../../state/api'
import { useT } from '../../state/i18n'
import { useSettings } from '../../state/settings'

/** The field expects the address of our own Worker, not Discogs itself (a common mix-up). */
function isDiscogsUrl(value: string): boolean {
  try {
    return /(^|\.)discogs\.com$/i.test(new URL(value).hostname)
  } catch {
    return /discogs\.com/i.test(value)
  }
}

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export function ConnectionSection() {
  const { t } = useT()
  const api = useApi()
  const { settings, update } = useSettings()
  const [draft, setDraft] = useState(settings.apiUrl)
  const [invalid, setInvalid] = useState<false | 'format' | 'discogs'>(false)
  const [test, setTest] = useState<
    { state: 'idle' | 'running' } | { state: 'ok' | 'fail'; message: string; warnings?: string[] }
  >({
    state: 'idle',
  })

  const save = (event: FormEvent) => {
    event.preventDefault()
    const value = draft.trim()
    if (value && isDiscogsUrl(value)) {
      setInvalid('discogs')
      return
    }
    if (value && !isValidUrl(value)) {
      setInvalid('format')
      return
    }
    setInvalid(false)
    setTest({ state: 'idle' })
    void update('apiUrl', value)
  }

  const runTest = async () => {
    setTest({ state: 'running' })
    try {
      const health = await api.health()
      const warnings: string[] = []
      // Older servers do not report `services`; treat that as "unknown" rather than missing.
      if (health.services?.discogs === false) warnings.push(t('settings.test.noDiscogs'))
      if (health.services?.vision === false) warnings.push(t('settings.test.noVision'))
      setTest({ state: 'ok', message: t('settings.test.ok', { version: health.version }), warnings })
    } catch (error) {
      setTest({ state: 'fail', message: t('settings.test.fail', { message: describeApiError(t, error) }) })
    }
  }

  return (
    <section id="connection" className="card scroll-mt-20 space-y-4 p-4" aria-labelledby="settings-connection">
      <h2 id="settings-connection" className="font-semibold">
        {t('settings.connection')}
      </h2>
      <p className="text-sm text-muted" data-testid="api-mode">
        {api.mode === 'mock' ? t('settings.mode.mock') : t('settings.mode.live', { url: api.baseUrl })}
      </p>
      {api.mode === 'mock' && (
        <div className="rounded-xl bg-surface-2 p-3 text-sm" data-testid="demo-steps">
          <p className="font-semibold">{t('settings.demo.howTo')}</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>{t('settings.demo.step1')}</li>
            <li>{t('settings.demo.step2')}</li>
            <li>{t('settings.demo.step3')}</li>
          </ol>
          <p className="mt-2 text-muted">{t('settings.demo.deployed')}</p>
        </div>
      )}
      <form onSubmit={save} className="space-y-2" noValidate>
        <label htmlFor="api-url" className="field-label">
          {t('settings.apiUrl')}
        </label>
        <div className="flex gap-2">
          <input
            id="api-url"
            className="input"
            type="url"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="https://krazek-api.example.workers.dev"
            value={draft}
            aria-invalid={invalid !== false}
            aria-describedby="api-url-hint"
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className="btn-secondary shrink-0">
            {t('common.save')}
          </button>
        </div>
        <p id="api-url-hint" className={`text-sm ${invalid ? 'text-danger' : 'text-muted'}`}>
          {invalid === 'discogs'
            ? t('settings.apiUrl.discogs')
            : invalid
              ? t('settings.apiUrl.invalid')
              : t('settings.apiUrl.hint')}
        </p>
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-secondary" onClick={() => void runTest()} disabled={test.state === 'running'}>
          {t('settings.test')}
        </button>
        {(test.state === 'ok' || test.state === 'fail') && (
          <div role="status" className="space-y-1 text-sm">
            <p className={test.state === 'ok' ? 'text-success' : 'text-danger'}>{test.message}</p>
            {test.state === 'ok' &&
              test.warnings?.map((warning) => (
                <p key={warning} className="text-danger" data-testid="api-warning">
                  {warning}
                </p>
              ))}
          </div>
        )}
      </div>
    </section>
  )
}
