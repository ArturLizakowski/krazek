import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CoverImage } from '../components/CoverImage'
import { ItemForm } from '../components/ItemForm'
import { ScreenHeader } from '../components/ScreenHeader'
import { ConfirmDialog } from '../components/Sheet'
import { EmptyState, LoadingState } from '../components/StateViews'
import { ChevronRightIcon, TrashIcon } from '../components/icons'
import { db } from '../db/db'
import { deleteCollectionItem, updateCollectionItem } from '../db/repo'
import { formatDate, formatMoney } from '../lib/format'
import { useT } from '../state/i18n'
import { useToast } from '../state/toast'

export function CollectionItemPage() {
  const { t, lang } = useT()
  const toast = useToast()
  const navigate = useNavigate()
  const { itemId = '' } = useParams()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const data = useLiveQuery(async () => {
    const item = await db.collection.get(itemId)
    if (!item) return { item: null, release: undefined }
    return { item, release: await db.releases.get(item.discogsId) }
  }, [itemId])

  if (data === undefined) {
    return (
      <>
        <ScreenHeader title={t('item.title')} back backTo="/collection" />
        <LoadingState />
      </>
    )
  }

  if (!data.item) {
    return (
      <>
        <ScreenHeader title={t('item.title')} back backTo="/collection" />
        <EmptyState
          title={t('item.notFound')}
          actions={
            <Link to="/collection" className="btn-primary">
              {t('tabs.collection')}
            </Link>
          }
        />
      </>
    )
  }

  const { item, release } = data
  const title = release?.title ?? `#${item.discogsId}`
  const market = release?.market?.lowestPrice

  return (
    <>
      <ScreenHeader title={title} subtitle={release?.artist} back backTo="/collection" />
      <div className="mx-auto max-w-3xl space-y-5 p-4 pb-10">
        <Link
          to={`/release/${item.discogsId}`}
          className="card flex items-center gap-4 p-3 transition-colors hover:bg-surface-2"
        >
          <CoverImage
            src={release?.coverUrl ?? release?.thumbUrl}
            alt={t('release.coverAlt', { artist: release?.artist ?? '', title })}
            className="size-24 shrink-0 rounded-2xl"
            eager
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold">{title}</p>
            <p className="truncate">{release?.artist}</p>
            <p className="truncate text-sm text-muted">
              {[release?.year, release?.labels[0]?.name, release?.labels[0]?.catalogNumber].filter(Boolean).join(' · ')}
            </p>
            <p className="mt-1 text-sm font-semibold text-accent">{t('item.releaseDetails')}</p>
          </div>
          <ChevronRightIcon className="shrink-0 text-muted" />
        </Link>

        <p className="text-sm text-muted">
          {t('item.addedAt', { date: formatDate(item.addedAt, lang) })} · {t('item.source')}: {t(`item.source.${item.source}`)}
          {market && (
            <>
              {' · '}
              {t('release.lowestPrice')}: {formatMoney(market, lang)}
            </>
          )}
        </p>

        <section className="card p-4" aria-labelledby="edit-heading">
          <h2 id="edit-heading" className="mb-4 font-semibold">
            {t('item.form.edit')}
          </h2>
          <ItemForm
            key={item.updatedAt}
            initial={item}
            submitLabel={t('common.save')}
            onSubmit={async (input) => {
              await updateCollectionItem(item.id, input)
              toast.show(t('item.saved'))
            }}
          />
        </section>

        <button type="button" className="btn-ghost w-full text-danger" onClick={() => setConfirmDelete(true)}>
          <TrashIcon size={20} /> {t('item.delete')}
        </button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={t('item.delete.confirmTitle')}
        body={t('item.delete.confirmBody')}
        confirmLabel={t('common.delete')}
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false)
          await deleteCollectionItem(item.id)
          toast.show(t('item.deleted'))
          void navigate('/collection', { replace: true })
        }}
      />
    </>
  )
}
