import { Link } from 'react-router'
import type { ReleaseSummary } from '../../shared/apiTypes'
import type { ItemSource } from '../db/types'
import { useT } from '../state/i18n'
import type { LibraryStatus } from '../state/library'
import { CoverImage } from './CoverImage'
import { CheckIcon, ChevronRightIcon, HeartIcon } from './icons'

export function releaseMeta(r: Pick<ReleaseSummary, 'year' | 'country' | 'formatDetails' | 'catalogNumber' | 'label'>) {
  return [r.year, r.country, r.label, r.catalogNumber, r.formatDetails].filter(Boolean).join(' · ')
}

/** A Discogs search hit / candidate. Links to the release details and passes the summary along. */
export function ReleaseRow({
  release,
  status,
  source = 'search',
}: {
  release: ReleaseSummary
  status?: LibraryStatus
  source?: ItemSource
}) {
  const { t } = useT()
  const owned = status?.owned.get(release.discogsId) ?? 0
  const wished = status?.wished.has(release.discogsId) ?? false

  return (
    <li>
      <Link
        to={`/release/${release.discogsId}`}
        state={{ summary: release, source }}
        className="flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-surface-2"
        data-testid="release-row"
      >
        <CoverImage
          src={release.thumbUrl ?? release.coverUrl}
          alt={t('release.coverAlt', { artist: release.artist, title: release.title })}
          className="size-16 shrink-0 rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{release.title}</p>
          <p className="truncate text-sm">{release.artist || t('common.unknownArtist')}</p>
          <p className="truncate text-xs text-muted">{releaseMeta(release)}</p>
          {(owned > 0 || wished) && (
            <p className="mt-1 flex flex-wrap gap-2 text-xs font-medium">
              {owned > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-accent-strong">
                  <CheckIcon size={14} /> {t('results.inCollection')} ({owned})
                </span>
              )}
              {wished && (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5">
                  <HeartIcon size={14} filled /> {t('results.onWishlist')}
                </span>
              )}
            </p>
          )}
        </div>
        <ChevronRightIcon className="shrink-0 text-muted" />
      </Link>
    </li>
  )
}
