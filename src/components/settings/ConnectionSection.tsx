import { useState, type FormEvent } from 'react'
import { cleanDiscogsToken } from '../../../shared/discogsToken'
import { describeApiError } from '../../api'
import type { MessageKey } from '../../i18n/translate'
import { useApi } from '../../state/api'
import { useT } from '../../state/i18n'
import { useSettings } from '../../state/settings'
import { useToast } from '../../state/toast'

const DISCOGS_TOKEN_PAGE = 'https://www.discogs.com/settings/developers'

type Notice = { tone: 'ok' | 'error'; key: MessageKey } | null

/** Last four characters, enough to recognise a saved secret without showing it. */
function last4(secret: string): string {
  return secret.slice(-4)
}

/**
 * Discogs token and optional Anthropic key. Both are stored only in this browser (IndexedDB settings)
 * and are excluded from backups; with a token the app talks to Discogs directly.
 */
export function ConnectionSection() {
  const { t } = useT()
  const api = useApi()
  const { show } = useToast()
  const { settings, update } = useSettings()
  const [tokenDraft, setTokenDraft] = useState('')
  const [tokenNotice, setTokenNotice] = useState<Notice>(null)
  const [keyDraft, setKeyDraft] = useState('')
  const [keyNotice, setKeyNotice] = useState<Notice>(null)
  const [test, setTest] = useState<
    { state: 'idle' | 'running' } | { state: 'ok' | 'fail'; message: string; warnings?: string[] }
  >({ state: 'idle' })

  const savedToken = cleanDiscogsToken(settings.discogsToken)

  const saveToken = (event: FormEvent) => {
    event.preventDefault()
    const raw = tokenDraft.trim()
    if (!raw) return
    const token = cleanDiscogsToken(raw)
    if (!token) {
      setTokenNotice({ tone: 'error', key: 'settings.token.invalid' })
      return
    }
    setTokenNotice({ tone: 'ok', key: token === raw ? 'settings.token.saved' : 'settings.token.extracted' })
    setTokenDraft('')
    setTest({ state: 'idle' })
    void update('discogsToken', token)
  }

  const removeToken = () => {
    setTokenNotice(null)
    setTest({ state: 'idle' })
    void update('discogsToken', '')
    show(t('settings.token.removed'))
  }

  const saveKey = (event: FormEvent) => {
    event.preventDefault()
    const key = keyDraft.trim()
    if (!key) return
    if (!key.startsWith('sk-ant-')) {
      setKeyNotice({ tone: 'error', key: 'settings.key.invalid' })
      return
    }
    setKeyNotice({ tone: 'ok', key: 'settings.key.saved' })
    setKeyDraft('')
    setTest({ state: 'idle' })
    void update('anthropicKey', key)
  }

  const removeKey = () => {
    setKeyNotice(null)
    void update('anthropicKey', '')
    show(t('settings.key.removed'))
  }

  const runTest = async () => {
    setTest({ state: 'running' })
    try {
      const health = await api.health()
      if (api.mode === 'mock') {
        setTest({ state: 'ok', message: t('settings.test.demo') })
        return
      }
      const warnings = health.services.vision ? [] : [t('settings.test.noVision')]
      setTest({ state: 'ok', message: t('settings.test.ok', { account: health.account ?? '?' }), warnings })
    } catch (error) {
      setTest({ state: 'fail', message: t('settings.test.fail', { message: describeApiError(t, error) }) })
    }
  }

  return (
    <section id="connection" className="card scroll-mt-20 space-y-5 p-4" aria-labelledby="settings-connection">
      <h2 id="settings-connection" className="font-semibold">
        {t('settings.connection')}
      </h2>
      <p className="text-sm text-muted" data-testid="api-mode">
        {api.mode === 'mock' ? t('settings.mode.mock') : t('settings.mode.live')}
      </p>

      <form onSubmit={saveToken} className="space-y-2" noValidate>
        <label htmlFor="discogs-token" className="field-label">
          {t('settings.token')}
        </label>
        {savedToken && (
          <p className="text-sm" data-testid="token-current">
            {t('settings.token.current', { last4: last4(savedToken) })}
          </p>
        )}
        <div className="flex gap-2">
          <input
            id="discogs-token"
            className="input"
            type="password"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={tokenDraft}
            aria-invalid={tokenNotice?.tone === 'error'}
            aria-describedby="discogs-token-hint"
            onChange={(e) => setTokenDraft(e.target.value)}
          />
          <button type="submit" className="btn-secondary shrink-0">
            {t('common.save')}
          </button>
        </div>
        <p id="discogs-token-hint" className="text-sm text-muted">
          {t('settings.token.hint')}
        </p>
        {tokenNotice && (
          <p role="status" className={`text-sm ${tokenNotice.tone === 'ok' ? 'text-success' : 'text-danger'}`}>
            {t(tokenNotice.key)}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <a className="text-sm font-medium text-accent underline underline-offset-2" href={DISCOGS_TOKEN_PAGE} target="_blank" rel="noreferrer">
            {t('settings.token.create')}
          </a>
          {savedToken && (
            <button type="button" className="btn-ghost min-h-11 px-3 text-sm" onClick={removeToken}>
              {t('settings.token.remove')}
            </button>
          )}
        </div>
      </form>

      <form onSubmit={saveKey} className="space-y-2" noValidate>
        <label htmlFor="anthropic-key" className="field-label">
          {t('settings.key')}
        </label>
        {settings.anthropicKey && (
          <p className="text-sm" data-testid="key-current">
            {t('settings.key.current', { last4: last4(settings.anthropicKey) })}
          </p>
        )}
        <div className="flex gap-2">
          <input
            id="anthropic-key"
            className="input"
            type="password"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={keyDraft}
            aria-invalid={keyNotice?.tone === 'error'}
            aria-describedby="anthropic-key-hint"
            onChange={(e) => setKeyDraft(e.target.value)}
          />
          <button type="submit" className="btn-secondary shrink-0">
            {t('common.save')}
          </button>
        </div>
        <p id="anthropic-key-hint" className="text-sm text-muted">
          {t('settings.key.hint')}
        </p>
        {keyNotice && (
          <p role="status" className={`text-sm ${keyNotice.tone === 'ok' ? 'text-success' : 'text-danger'}`}>
            {t(keyNotice.key)}
          </p>
        )}
        {settings.anthropicKey && (
          <button type="button" className="btn-ghost min-h-11 px-3 text-sm" onClick={removeKey}>
            {t('settings.key.remove')}
          </button>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-secondary" onClick={() => void runTest()} disabled={test.state === 'running'}>
          {t('settings.test')}
        </button>
        {(test.state === 'ok' || test.state === 'fail') && (
          <div role="status" className="space-y-1 text-sm" data-testid="connection-status">
            <p className={test.state === 'ok' ? 'text-success' : 'text-danger'}>{test.message}</p>
            {test.state === 'ok' &&
              test.warnings?.map((warning) => (
                <p key={warning} className="text-muted" data-testid="api-warning">
                  {warning}
                </p>
              ))}
          </div>
        )}
      </div>
    </section>
  )
}
