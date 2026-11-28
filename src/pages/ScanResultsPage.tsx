import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { digitsOnly } from '../../shared/barcode'
import { describeApiError } from '../api'
import { CoverImage } from '../components/CoverImage'
import { CONNECT_LINK, DemoNotice } from '../components/DemoNotice'
import { ReleaseRow } from '../components/ReleaseRow'
import { ScreenHeader } from '../components/ScreenHeader'
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews'
import { BarcodeIcon, CameraIcon, SearchIcon } from '../components/icons'
import { findReleasesByBarcode } from '../db/repo'
import { useAsync } from '../lib/useAsync'
import { useApi } from '../state/api'
import { useT } from '../state/i18n'
import { useLibraryStatus } from '../state/library'
import { useOnline } from '../state/online'

export function ScanResultsPage() {
  const { t, tp } = useT()
  const api = useApi()
  const online = useOnline()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const code = digitsOnly(params.get('barcode') ?? '')
  const status = useLibraryStatus()
  const localMatches = useLiveQuery(() => (code ? findReleasesByBarcode(code) : []), [code])

  const search = useAsync(code && online ? `barcode:${code}:${api.baseUrl}` : null, (signal) =>
    api.search({ barcode: code }, { signal }),
  )

  // Exactly one hit: go straight to the release (replace, so "back" returns to the scanner).
  const single = search.status === 'success' && search.data.results.length === 1 ? search.data.results[0] : undefined
  useEffect(() => {
    if (single) void navigate(`/release/${single.discogsId}`, { replace: true, state: { summary: single, source: 'barcode' } })
  }, [single, navigate])

  const owned = (localMatches ?? []).filter((r) => (status?.owned.get(r.discogsId) ?? 0) > 0)

  const alternatives = (
    <>
      <Link to="/scan/cover" className="btn-primary">
        <CameraIcon size={20} /> {t('results.tryCover')}
      </Link>
      <Link to="/search" className="btn-secondary">
        <SearchIcon size={20} /> {t('results.trySearch')}
      </Link>
      <Link to="/scan" replace className="btn-ghost">
        <BarcodeIcon size={20} /> {t('results.scanAgain')}
      </Link>
      {api.mode === 'mock' && (
        <Link to={CONNECT_LINK} className="btn-ghost">
          {t('demo.connect')}
        </Link>
      )}
    </>
  )

  let body
  if (!code) {
    body = <EmptyState title={t('scan.manual.invalid')} actions={alternatives} />
  } else if (!online) {
    body = <OfflineState />
  } else if (search.status === 'loading' || search.status === 'idle' || single) {
    body = <LoadingState label={t('results.searching')} />
  } else if (search.status === 'error') {
    body = <ErrorState message={describeApiError(t, search.error)} onRetry={search.reload} />
  } else if (search.data.results.length === 0) {
    body = (
      <EmptyState
        icon={<BarcodeIcon size={48} />}
        title={t('results.empty.title')}
        body={api.mode === 'mock' ? t('demo.results.empty', { code }) : t('results.empty.body', { code })}
        actions={alternatives}
      />
    )
  } else {
    body = (
      <section aria-labelledby="results-heading" className="px-2">
        <h2 id="results-heading" className="px-2 pb-2 text-sm font-medium text-muted">
          {tp('results.count', search.data.total)}
        </h2>
        <ul className="space-y-1">
          {search.data.results.map((release) => (
            <ReleaseRow key={release.discogsId} release={release} status={status} source="barcode" />
          ))}
        </ul>
      </section>
    )
  }

  return (
    <>
      <ScreenHeader title={t('results.title', { code })} back backTo="/scan" />
      <DemoNotice />
      <div className="mx-auto max-w-3xl space-y-4 py-4">
        {owned.length > 0 && (
          <section className="card mx-4 p-4" aria-labelledby="local-match" data-testid="local-match">
            <h2 id="local-match" className="mb-3 text-sm font-semibold text-accent">
              {t('results.localMatch')}
            </h2>
            <ul className="space-y-2">
              {owned.map((release) => (
                <li key={release.discogsId}>
                  <Link to={`/release/${release.discogsId}`} className="flex items-center gap-3">
                    <CoverImage
                      src={release.thumbUrl ?? release.coverUrl}
                      alt={t('release.coverAlt', { artist: release.artist, title: release.title })}
                      className="size-12 shrink-0 rounded-lg"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{release.title}</span>
                      <span className="block truncate text-sm text-muted">
                        {release.artist} · {t('collection.copies', { count: status?.owned.get(release.discogsId) ?? 0 })}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {body}
      </div>
    </>
  )
}
