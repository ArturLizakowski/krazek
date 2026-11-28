import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { AddToCollectionSheet } from '../components/AddToCollectionSheet'
import { CoverImage } from '../components/CoverImage'
import { ScreenHeader } from '../components/ScreenHeader'
import { EmptyState, LoadingState } from '../components/StateViews'
import { HeartIcon, SearchIcon, TrashIcon } from '../components/icons'
import { addToWishlist, getWishlistEntries, removeFromWishlist } from '../db/repo'
import type { ReleaseRecord } from '../db/types'
import { formatMoney } from '../lib/format'
import { useT } from '../state/i18n'
import { useToast } from '../state/toast'

export function WishlistPage() {
  const { t, tp, lang } = useT()
  const toast = useToast()
  const entries = useLiveQuery(getWishlistEntries)
  const [buying, setBuying] = useState<ReleaseRecord | null>(null)

  const remove = async (release: ReleaseRecord | undefined, discogsId: number) => {
    await removeFromWishlist(discogsId)
    toast.show(t('release.wishlistRemoved'), {
      action: release ? { label: t('common.undo'), onClick: () => void addToWishlist(release) } : undefined,
    })
  }

  return (
    <>
      <ScreenHeader
        title={t('wishlist.title')}
        subtitle={entries && entries.length > 0 ? tp('wishlist.count', entries.length) : undefined}
        large
      />
      {entries === undefined ? (
        <LoadingState />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<HeartIcon size={48} />}
          title={t('wishlist.empty.title')}
          body={t('wishlist.empty.body')}
          actions={
            <Link to="/search" className="btn-primary">
              <SearchIcon size={20} /> {t('wishlist.empty.search')}
            </Link>
          }
        />
      ) : (
        <ul className="mx-auto max-w-3xl space-y-3 p-4">
          {entries.map(({ item, release }) => {
            const title = release?.title ?? `#${item.discogsId}`
            const lowest = release?.market?.lowestPrice
            return (
              <li key={item.id} className="card p-3" data-testid="wishlist-item">
                <Link
                  to={`/release/${item.discogsId}`}
                  state={{ source: 'wishlist' }}
                  className="flex items-center gap-3"
                >
                  <CoverImage
                    src={release?.thumbUrl ?? release?.coverUrl}
                    alt={t('release.coverAlt', { artist: release?.artist ?? '', title })}
                    className="size-16 shrink-0 rounded-xl"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{title}</p>
                    <p className="truncate text-sm">{release?.artist}</p>
                    <p className="truncate text-xs text-muted">
                      {[release?.year, release && t(`format.${release.format}`)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {lowest && (
                    <span className="shrink-0 rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold text-accent-strong">
                      {t('wishlist.lowest', { price: formatMoney(lowest, lang) })}
                    </span>
                  )}
                </Link>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    className="btn-secondary min-h-11 flex-1 px-3 text-sm"
                    disabled={!release}
                    onClick={() => release && setBuying(release)}
                  >
                    {t('wishlist.bought')}
                  </button>
                  <button
                    type="button"
                    className="icon-btn border border-border"
                    aria-label={`${t('wishlist.remove')}: ${title}`}
                    onClick={() => void remove(release, item.discogsId)}
                  >
                    <TrashIcon size={20} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {buying && <AddToCollectionSheet release={buying} source="wishlist" open onClose={() => setBuying(null)} />}
    </>
  )
}
