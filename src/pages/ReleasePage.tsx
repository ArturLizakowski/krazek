import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import type { ReleaseSummary } from '../../shared/apiTypes'
import { ApiError, describeApiError } from '../api'
import { AddToCollectionSheet } from '../components/AddToCollectionSheet'
import { CoverImage } from '../components/CoverImage'
import { ScreenHeader } from '../components/ScreenHeader'
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews'
import { ChevronRightIcon, ExternalIcon, HeartIcon, PlusIcon } from '../components/icons'
import { db } from '../db/db'
import {
  addToWishlist,
  discogsReleaseUrl,
  releaseFromDetails,
  releaseFromSummary,
  removeFromWishlist,
  upsertRelease,
} from '../db/repo'
import type { ItemSource, ReleaseRecord } from '../db/types'
import { formatDate, formatMoney } from '../lib/format'
import { displayCredit } from '../lib/text'
import { useAsync } from '../lib/useAsync'
import { useApi } from '../state/api'
import { useT } from '../state/i18n'
import { useOnline } from '../state/online'
import { useSettings } from '../state/settings'
import { useToast } from '../state/toast'

interface LocationState {
  summary?: ReleaseSummary
  source?: ItemSource
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-border py-2.5 last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  )
}

export function ReleasePage() {
  const { t, lang } = useT()
  const api = useApi()
  const online = useOnline()
  const toast = useToast()
  const { settings } = useSettings()
  const { id: idParam } = useParams()
  const location = useLocation()
  const state = (location.state ?? {}) as LocationState
  const id = Number(idParam)
  const validId = Number.isInteger(id) && id > 0
  const [adding, setAdding] = useState(false)

  const cached = useLiveQuery(() => (validId ? db.releases.get(id) : undefined), [id, validId])
  const copies = useLiveQuery(
    () => (validId ? db.collection.where('discogsId').equals(id).sortBy('addedAt') : []),
    [id, validId],
  )
  const wished = useLiveQuery(
    async () => (validId ? (await db.wishlist.where('discogsId').equals(id).count()) > 0 : false),
    [id, validId],
  )

  const remote = useAsync(
    validId && online ? `release:${id}:${settings.marketCurrency}:${api.baseUrl}` : null,
    (signal) => api.getRelease(id, { currency: settings.marketCurrency, signal }),
  )

  // Keep the local copy fresh (prices, covers) for releases the user owns or wishes for.
  const referenced = (copies?.length ?? 0) > 0 || wished === true
  const fresh = remote.status === 'success' ? remote.data : undefined
  useEffect(() => {
    if (fresh && referenced) void upsertRelease(releaseFromDetails(fresh))
  }, [fresh, referenced])

  const summary = state.summary?.discogsId === id ? state.summary : undefined
  const release: ReleaseRecord | undefined = fresh
    ? releaseFromDetails(fresh)
    : (cached ?? (summary ? releaseFromSummary(summary) : undefined))
  const source: ItemSource = wished ? 'wishlist' : (state.source ?? 'search')

  const title = release?.title ?? t('release.title')

  if (!validId) {
    return (
      <>
        <ScreenHeader title={t('release.title')} back backTo="/scan" />
        <EmptyState title={t('release.notFound')} />
      </>
    )
  }

  if (!release) {
    let body
    if (!online) body = <OfflineState />
    else if (remote.status === 'error') {
      body =
        remote.error instanceof ApiError && remote.error.code === 'not_found' ? (
          <EmptyState title={t('release.notFound')} />
        ) : (
          <ErrorState message={describeApiError(t, remote.error)} onRetry={remote.reload} />
        )
    } else body = <LoadingState />
    return (
      <>
        <ScreenHeader title={title} back backTo="/scan" />
        {body}
      </>
    )
  }

  const label = release.labels[0]
  const market = release.market
  const ownedCount = copies?.length ?? 0

  const toggleWishlist = async () => {
    if (wished) {
      await removeFromWishlist(release.discogsId)
      toast.show(t('release.wishlistRemoved'))
    } else {
      await addToWishlist(release)
      toast.show(t('release.wishlistAdded'))
    }
  }

  return (
    <>
      <ScreenHeader title={title} subtitle={release.artist} back backTo="/scan" />
      <article className="mx-auto max-w-3xl space-y-6 p-4 pb-10">
        <div className="flex flex-col gap-5 sm:flex-row">
          <CoverImage
            src={release.coverUrl ?? release.thumbUrl}
            alt={t('release.coverAlt', { artist: release.artist, title: release.title })}
            className="mx-auto aspect-square w-full max-w-xs shrink-0 rounded-3xl shadow-lg sm:mx-0 sm:w-56"
            eager
          />
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <h2 className="text-2xl leading-tight font-bold">{release.title}</h2>
              <p className="mt-1 text-lg">{displayCredit(release.artistCredit || release.artist)}</p>
            </div>
            <p className="flex flex-wrap gap-2 text-sm">
              {[t(`format.${release.format}`), release.year, release.country].filter(Boolean).map((chip) => (
                <span key={String(chip)} className="rounded-full bg-surface-2 px-3 py-1 font-medium">
                  {chip}
                </span>
              ))}
            </p>
            {!release.fetchedAt && remote.status !== 'loading' && (
              <p className="text-sm text-muted" role="note">
                {t('release.partial')}
              </p>
            )}
            {remote.status === 'error' && !(remote.error instanceof ApiError && remote.error.code === 'not_found') && (
              <p className="text-sm text-danger" role="alert">
                {describeApiError(t, remote.error)}
              </p>
            )}
            <div className="flex flex-col gap-3 pt-1 sm:flex-row">
              <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
                <PlusIcon size={20} /> {ownedCount > 0 ? t('release.addAnother') : t('release.addToCollection')}
              </button>
              <button
                type="button"
                className="btn-secondary"
                aria-pressed={wished === true}
                onClick={() => void toggleWishlist()}
              >
                <HeartIcon size={20} filled={wished === true} className={wished ? 'text-accent' : ''} />
                {wished ? t('release.removeFromWishlist') : t('release.addToWishlist')}
              </button>
            </div>
          </div>
        </div>

        {ownedCount > 0 && (
          <section className="card p-4" aria-labelledby="owned-heading" data-testid="owned-copies">
            <h3 id="owned-heading" className="mb-2 font-semibold text-accent">
              {t('release.ownedCopies', { count: ownedCount })}
            </h3>
            <ul>
              {copies?.map((copy, index) => (
                <li key={copy.id}>
                  <Link
                    to={`/collection/${copy.id}`}
                    className="-mx-2 flex min-h-12 items-center gap-3 rounded-xl px-2 hover:bg-surface-2"
                  >
                    <span className="flex-1">
                      {t('release.copyLink', { n: index + 1 })}
                      <span className="text-muted">
                        {[
                          copy.mediaCondition,
                          copy.sleeveCondition && t(`grade.${copy.sleeveCondition}`).split(' – ')[0],
                          copy.purchasePrice && formatMoney(copy.purchasePrice, lang),
                        ]
                          .filter(Boolean)
                          .map((part) => ` · ${part}`)
                          .join('')}
                      </span>
                    </span>
                    <ChevronRightIcon className="text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="card p-4" aria-labelledby="market-heading" data-testid="market">
          <h3 id="market-heading" className="mb-2 font-semibold">
            {t('release.market')}
          </h3>
          {market ? (
            <>
              {!market.lowestPrice && <p className="py-2 text-muted">{t('release.noMarket')}</p>}
              <dl>
                {market.lowestPrice && (
                  <DetailRow label={t('release.lowestPrice')}>{formatMoney(market.lowestPrice, lang)}</DetailRow>
                )}
                <DetailRow label={t('release.forSale')}>{market.numForSale ?? 0}</DetailRow>
              </dl>
              <p className="pt-2 text-xs text-muted">
                {t('release.marketUpdated', {
                  date: formatDate(market.fetchedAt, lang, { dateStyle: 'medium', timeStyle: 'short' }),
                })}
              </p>
            </>
          ) : (
            <p className="text-muted">{remote.status === 'loading' ? t('common.loading') : t('state.offline.title')}</p>
          )}
          <a
            href={release.discogsUrl || discogsReleaseUrl(release.discogsId)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex min-h-11 items-center gap-1.5 font-semibold text-accent"
          >
            {t('release.openDiscogs')} <ExternalIcon size={18} />
          </a>
        </section>

        <section className="card p-4" aria-labelledby="details-heading">
          <h3 id="details-heading" className="sr-only">
            {t('release.title')}
          </h3>
          <dl>
            {label && <DetailRow label={t('release.label')}>{label.name}</DetailRow>}
            {label?.catalogNumber && <DetailRow label={t('release.catno')}>{label.catalogNumber}</DetailRow>}
            {release.year && <DetailRow label={t('release.year')}>{release.year}</DetailRow>}
            {release.country && <DetailRow label={t('release.country')}>{release.country}</DetailRow>}
            {release.formatDetails && <DetailRow label={t('release.format')}>{release.formatDetails}</DetailRow>}
            {release.genres.length > 0 && (
              <DetailRow label={t('release.genres')}>{[...release.genres, ...release.styles].join(', ')}</DetailRow>
            )}
            {release.barcodes.length > 0 && (
              <DetailRow label={t('release.barcodes')}>
                <span className="font-mono text-sm">{release.barcodes.join(', ')}</span>
              </DetailRow>
            )}
          </dl>
        </section>

        <section aria-labelledby="tracklist-heading">
          <h3 id="tracklist-heading" className="mb-2 text-lg font-semibold">
            {t('release.tracklist')}
          </h3>
          {release.tracklist.length === 0 ? (
            <p className="text-muted">{remote.status === 'loading' ? t('common.loading') : t('release.noTracklist')}</p>
          ) : (
            <ol className="card divide-y divide-border px-4" data-testid="tracklist">
              {release.tracklist.map((track, index) =>
                track.type === 'heading' ? (
                  <li key={index} className="pt-4 pb-1 text-sm font-semibold tracking-wide text-muted uppercase">
                    {track.title}
                  </li>
                ) : (
                  <li key={index} className="flex min-h-11 items-center gap-3 py-2">
                    <span className="w-9 shrink-0 font-mono text-sm text-muted">{track.position}</span>
                    <span className="flex-1">{track.title}</span>
                    {track.duration && <span className="font-mono text-sm text-muted">{track.duration}</span>}
                  </li>
                ),
              )}
            </ol>
          )}
        </section>

        <p className="text-center text-xs text-muted">{t('settings.attribution.data')}</p>
      </article>

      <AddToCollectionSheet release={release} source={source} open={adding} onClose={() => setAdding(false)} />
    </>
  )
}
