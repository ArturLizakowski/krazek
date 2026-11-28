import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import type { MediaFormat, ReleaseSummary, SearchParams } from '../../shared/apiTypes'
import { describeApiError, isAbortError } from '../api'
import { ReleaseRow } from '../components/ReleaseRow'
import { ScanModeTabs } from '../components/ScanModeTabs'
import { ScreenHeader } from '../components/ScreenHeader'
import { EmptyState, ErrorState, LoadingState, OfflineState, Spinner } from '../components/StateViews'
import { SearchIcon } from '../components/icons'
import { useApi } from '../state/api'
import { useT } from '../state/i18n'
import { useLibraryStatus } from '../state/library'
import { useOnline } from '../state/online'

const FIELDS = ['artist', 'title', 'catno', 'q'] as const
type Field = (typeof FIELDS)[number]

function paramsFromUrl(search: URLSearchParams): SearchParams {
  const format = search.get('format')
  return {
    artist: search.get('artist') ?? undefined,
    title: search.get('title') ?? undefined,
    catno: search.get('catno') ?? undefined,
    q: search.get('q') ?? undefined,
    format: format === 'vinyl' || format === 'cd' || format === 'cassette' ? format : undefined,
  }
}

function hasQuery(p: SearchParams): boolean {
  return FIELDS.some((f) => p[f]?.trim())
}

type Results = { key: string } & (
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'error'; error: unknown }
  | { state: 'ready'; items: ReleaseSummary[]; page: number; pages: number; total: number; loadingMore: boolean }
)

export function SearchPage() {
  const { t, tp } = useT()
  const api = useApi()
  const online = useOnline()
  const status = useLibraryStatus()
  const [urlParams, setUrlParams] = useSearchParams()
  const query = paramsFromUrl(urlParams)
  const queryKey = urlParams.toString()

  const [form, setForm] = useState<Record<Field, string> & { format: MediaFormat | '' }>(() => ({
    artist: query.artist ?? '',
    title: query.title ?? '',
    catno: query.catno ?? '',
    q: query.q ?? '',
    format: query.format ?? '',
  }))
  const [formError, setFormError] = useState(false)
  const [stored, setResults] = useState<Results>({ key: '', state: 'idle' })
  const [retryToken, setRetryToken] = useState(0)
  const requestKey = `${queryKey}#${retryToken}`
  // Results belong to a specific query: anything else means a request is in flight.
  const results: Results = stored.key === requestKey ? stored : { key: requestKey, state: 'loading' }

  useEffect(() => {
    const params = paramsFromUrl(new URLSearchParams(queryKey))
    if (!hasQuery(params) || !online) return
    const controller = new AbortController()
    const key = `${queryKey}#${retryToken}`
    api
      .search({ ...params, page: 1 }, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return
        setResults({
          key,
          state: 'ready',
          items: res.results,
          page: res.page,
          pages: res.pages,
          total: res.total,
          loadingMore: false,
        })
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted && !isAbortError(error)) setResults({ key, state: 'error', error })
      })
    return () => controller.abort()
  }, [api, queryKey, online, retryToken])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const next = new URLSearchParams()
    for (const field of FIELDS) if (form[field].trim()) next.set(field, form[field].trim())
    if (!FIELDS.some((f) => next.has(f))) {
      setFormError(true)
      return
    }
    setFormError(false)
    if (form.format) next.set('format', form.format)
    if (next.toString() === queryKey) setRetryToken((n) => n + 1)
    else setUrlParams(next, { replace: true })
  }

  const loadMore = async () => {
    if (results.state !== 'ready' || results.loadingMore) return
    setResults({ ...results, loadingMore: true })
    try {
      const res = await api.search({ ...query, page: results.page + 1 })
      setResults((prev) =>
        prev.state === 'ready'
          ? { ...prev, items: [...prev.items, ...res.results], page: res.page, pages: res.pages, loadingMore: false }
          : prev,
      )
    } catch (error) {
      setResults({ key: requestKey, state: 'error', error })
    }
  }

  const active = hasQuery(query)
  let body
  if (!active) {
    body = <p className="px-2 py-6 text-center text-muted">{t('search.prompt')}</p>
  } else if (!online) {
    body = <OfflineState />
  } else if (results.state === 'idle' || results.state === 'loading') {
    body = <LoadingState />
  } else if (results.state === 'error') {
    body = <ErrorState message={describeApiError(t, results.error)} onRetry={() => setRetryToken((n) => n + 1)} />
  } else if (results.items.length === 0) {
    body = <EmptyState icon={<SearchIcon size={48} />} title={t('search.empty.title')} body={api.mode === 'mock' ? t('demo.search.empty') : t('search.empty.body')} />
  } else {
    body = (
      <section aria-labelledby="search-results">
        <h2 id="search-results" className="px-2 pb-2 text-sm font-medium text-muted">
          {tp('results.count', results.total)}
        </h2>
        <ul className="-mx-2 space-y-1">
          {results.items.map((release) => (
            <ReleaseRow key={release.discogsId} release={release} status={status} />
          ))}
        </ul>
        {results.page < results.pages && (
          <div className="mt-4 flex justify-center">
            <button type="button" className="btn-secondary" onClick={() => void loadMore()} disabled={results.loadingMore}>
              {results.loadingMore ? <Spinner size={22} /> : t('common.showMore')}
            </button>
          </div>
        )}
      </section>
    )
  }

  const input = (field: Field, label: string, extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {}) => (
    <label className="block">
      <span className="field-label">{label}</span>
      <input
        className="input"
        value={form[field]}
        autoComplete="off"
        autoCapitalize={field === 'catno' ? 'characters' : 'words'}
        onChange={(e) => setForm({ ...form, [field]: e.target.value })}
        {...extra}
      />
    </label>
  )

  return (
    <>
      <ScreenHeader title={t('scan.title')} large />
      <ScanModeTabs />
      <div className="mx-auto max-w-3xl space-y-5 p-4">
        <form onSubmit={submit} className="card space-y-4 p-4" role="search" aria-label={t('search.title')} noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            {input('artist', t('search.artist'))}
            {input('title', t('search.releaseTitle'))}
            {input('catno', t('search.catno'))}
            <label className="block">
              <span className="field-label">{t('search.format')}</span>
              <select
                className="input"
                value={form.format}
                onChange={(e) => setForm({ ...form, format: e.target.value as MediaFormat | '' })}
              >
                <option value="">{t('search.anyFormat')}</option>
                <option value="vinyl">{t('format.vinyl')}</option>
                <option value="cd">{t('format.cd')}</option>
                <option value="cassette">{t('format.cassette')}</option>
              </select>
            </label>
          </div>
          {input('q', t('search.q'), { enterKeyHint: 'search' })}
          {formError && (
            <p className="text-sm text-danger" role="alert">
              {t('search.needQuery')}
            </p>
          )}
          <button type="submit" className="btn-primary w-full" disabled={!online}>
            <SearchIcon size={20} /> {t('search.submit')}
          </button>
        </form>
        {body}
      </div>
    </>
  )
}
