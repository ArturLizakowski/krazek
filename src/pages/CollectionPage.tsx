import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { MediaFormat } from '../../shared/apiTypes'
import { CoverImage } from '../components/CoverImage'
import { InstallBanner } from '../components/InstallBanner'
import { ScreenHeader } from '../components/ScreenHeader'
import { Sheet } from '../components/Sheet'
import { EmptyState, LoadingState } from '../components/StateViews'
import { FilterIcon, GridIcon, ListIcon, RecordIcon, SearchIcon, UploadIcon } from '../components/icons'
import { getCollectionEntries } from '../db/repo'
import type { CollectionEntry, Grade } from '../db/types'
import {
  activeFilterCount,
  facets,
  filterEntries,
  marketValue,
  SORTS,
  sortEntries,
  summarize,
  type CollectionFilters,
  type SortKey,
} from '../lib/collection'
import { formatMoney } from '../lib/format'
import { useEnrichment } from '../state/enrichment'
import { useT } from '../state/i18n'
import { useSettings } from '../state/settings'

const SORT_LABELS: Record<SortKey, Parameters<ReturnType<typeof useT>['t']>[0]> = {
  added: 'collection.sort.added',
  artist: 'collection.sort.artist',
  title: 'collection.sort.title',
  yearDesc: 'collection.sort.yearDesc',
  yearAsc: 'collection.sort.yearAsc',
  priceDesc: 'collection.sort.priceDesc',
  valueDesc: 'collection.sort.valueDesc',
  shelf: 'collection.sort.shelf',
}

function readFilters(params: URLSearchParams): CollectionFilters {
  return {
    format: (params.get('format') as MediaFormat | null) ?? undefined,
    condition: (params.get('cond') as Grade | 'none' | null) ?? undefined,
    genre: params.get('genre') ?? undefined,
    shelf: params.get('shelf') ?? undefined,
  }
}

function ChipGroup<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T | undefined
  options: { value: T; label: string }[]
  onChange: (value: T | undefined) => void
}) {
  const { t } = useT()
  if (options.length === 0) return null
  return (
    <fieldset className="space-y-2">
      <legend className="field-label">{label}</legend>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="chip" aria-pressed={value === undefined} onClick={() => onChange(undefined)}>
          {t('collection.filter.all')}
        </button>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className="chip"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Summary({ entries }: { entries: CollectionEntry[] }) {
  const { t, lang } = useT()
  const summary = summarize(entries)
  const money = (values: { amount: number; currency: string }[]) =>
    values.length ? values.map((v) => formatMoney(v, lang)).join(' + ') : t('collection.summary.none')
  return (
    <dl className="card grid grid-cols-2 gap-4 p-4" data-testid="collection-summary">
      <div>
        <dt className="text-xs font-medium text-muted uppercase">{t('collection.summary.purchase')}</dt>
        <dd className="mt-1 text-lg font-bold">{money(summary.purchase)}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted uppercase">{t('collection.summary.market')}</dt>
        <dd className="mt-1 text-lg font-bold">{money(summary.market)}</dd>
        <dd className="text-xs text-muted">
          {t('collection.summary.coverage', { known: summary.marketKnown, total: summary.items })}
        </dd>
      </div>
    </dl>
  )
}

function GridItem({ entry }: { entry: CollectionEntry }) {
  const { t } = useT()
  const { item, release } = entry
  const title = release?.title ?? `#${item.discogsId}`
  return (
    <li>
      <Link to={`/collection/${item.id}`} className="group block" data-testid="collection-item">
        <CoverImage
          src={release?.thumbUrl ?? release?.coverUrl}
          alt={t('release.coverAlt', { artist: release?.artist ?? '', title })}
          className="aspect-square rounded-2xl shadow-sm transition-transform group-hover:scale-[1.02]"
        />
        <p className="mt-2 line-clamp-1 font-semibold">{title}</p>
        <p className="line-clamp-1 text-sm text-muted">
          {release?.artist}
          {item.mediaCondition && ` · ${item.mediaCondition}`}
        </p>
      </Link>
    </li>
  )
}

function ListItem({ entry }: { entry: CollectionEntry }) {
  const { t, lang } = useT()
  const { item, release } = entry
  const title = release?.title ?? `#${item.discogsId}`
  const value = marketValue(entry)
  const meta = [
    release?.year,
    release && t(`format.${release.format}`),
    item.mediaCondition,
    item.shelf && `${t('item.shelf')} ${item.shelf}${item.shelfPosition ? `/${item.shelfPosition}` : ''}`,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <li>
      <Link
        to={`/collection/${item.id}`}
        className="flex items-center gap-3 rounded-2xl p-2 hover:bg-surface-2"
        data-testid="collection-item"
      >
        <CoverImage
          src={release?.thumbUrl ?? release?.coverUrl}
          alt={t('release.coverAlt', { artist: release?.artist ?? '', title })}
          className="size-14 shrink-0 rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{title}</p>
          <p className="truncate text-sm">{release?.artist}</p>
          <p className="truncate text-xs text-muted">{meta}</p>
        </div>
        <div className="shrink-0 text-right text-sm">
          {item.purchasePrice && <p className="font-medium">{formatMoney(item.purchasePrice, lang)}</p>}
          {value && <p className="text-xs text-muted">{formatMoney(value, lang)}</p>}
        </div>
      </Link>
    </li>
  )
}

export function CollectionPage() {
  const { t, tp, lang } = useT()
  const { settings, update } = useSettings()
  const { progress, stop } = useEnrichment()
  const [params, setParams] = useSearchParams()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const entries = useLiveQuery(getCollectionEntries)

  const query = params.get('q') ?? ''
  const sortParam = params.get('sort') as SortKey | null
  const sort: SortKey = sortParam && (SORTS as readonly string[]).includes(sortParam) ? sortParam : 'added'
  const filters = readFilters(params)
  const filterCount = activeFilterCount(filters)

  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const paramsKey = params.toString()
  const visible = useMemo(() => {
    if (!entries) return []
    const current = new URLSearchParams(paramsKey)
    return sortEntries(filterEntries(entries, current.get('q') ?? '', readFilters(current)), sort, lang)
  }, [entries, paramsKey, sort, lang])
  const available = useMemo(() => (entries ? facets(entries) : null), [entries])

  const view = settings.collectionView
  const header = (
    <ScreenHeader
      title={t('collection.title')}
      subtitle={entries ? tp('collection.count', entries.length) : undefined}
      large
      actions={
        <button
          type="button"
          className="icon-btn"
          onClick={() => void update('collectionView', view === 'grid' ? 'list' : 'grid')}
          aria-label={`${t('collection.view')}: ${view === 'grid' ? t('collection.view.list') : t('collection.view.grid')}`}
        >
          {view === 'grid' ? <ListIcon /> : <GridIcon />}
        </button>
      }
    />
  )

  if (entries === undefined) {
    return (
      <>
        {header}
        <LoadingState />
      </>
    )
  }

  if (entries.length === 0) {
    return (
      <>
        {header}
        <div className="mx-auto max-w-3xl px-4 pt-4">
          <InstallBanner />
        </div>
        <EmptyState
          icon={<RecordIcon size={48} />}
          title={t('collection.empty.title')}
          body={t('collection.empty.body')}
          actions={
            <>
              <Link to="/scan" className="btn-primary">
                {t('collection.empty.scan')}
              </Link>
              <Link to="/settings#data" className="btn-secondary">
                <UploadIcon size={20} /> {t('collection.empty.import')}
              </Link>
            </>
          }
        />
      </>
    )
  }

  return (
    <>
      {header}
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <InstallBanner />

        {progress.running && (
          <div className="card flex items-center gap-3 p-3 text-sm" role="status">
            <span className="flex-1">{t('settings.enrich.running', { done: progress.done, total: progress.total })}</span>
            <button type="button" className="btn-ghost min-h-10 px-3" onClick={stop}>
              {t('settings.enrich.stop')}
            </button>
          </div>
        )}

        <Summary entries={visible.length === entries.length ? entries : visible} />

        <div className="flex gap-2">
          <label className="relative flex-1">
            <span className="sr-only">{t('collection.searchLabel')}</span>
            <SearchIcon size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              className="input pl-11"
              placeholder={t('collection.searchPlaceholder')}
              value={query}
              enterKeyHint="search"
              onChange={(e) => setParam('q', e.target.value)}
            />
          </label>
          <button
            type="button"
            className={`btn-secondary shrink-0 px-4 ${filterCount ? 'border-accent text-accent' : ''}`}
            onClick={() => setFiltersOpen(true)}
            aria-label={filterCount ? t('collection.filtersActive', { count: filterCount }) : t('collection.filters')}
          >
            <FilterIcon size={20} />
            <span className="hidden sm:inline">
              {filterCount ? t('collection.filtersActive', { count: filterCount }) : t('collection.filters')}
            </span>
            {filterCount > 0 && <span className="sm:hidden">{filterCount}</span>}
          </button>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <span className="shrink-0 text-muted">{t('collection.sort')}:</span>
          <select
            className="min-h-11 min-w-0 flex-1 truncate rounded-xl border border-border bg-surface px-3 font-medium sm:flex-none"
            value={sort}
            onChange={(e) => setParam('sort', e.target.value === 'added' ? undefined : e.target.value)}
          >
            {SORTS.map((key) => (
              <option key={key} value={key}>
                {t(SORT_LABELS[key])}
              </option>
            ))}
          </select>
          {visible.length !== entries.length && (
            <span className="ml-auto shrink-0 text-muted" aria-live="polite">
              {tp('collection.count', visible.length)}
            </span>
          )}
        </label>

        {visible.length === 0 ? (
          <EmptyState
            icon={<SearchIcon size={40} />}
            title={t('collection.noResults.title')}
            body={t('collection.noResults.body')}
            actions={
              <button type="button" className="btn-secondary" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                {t('collection.filter.clear')}
              </button>
            }
          />
        ) : view === 'grid' ? (
          <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4" data-view="grid">
            {visible.map((entry) => (
              <GridItem key={entry.item.id} entry={entry} />
            ))}
          </ul>
        ) : (
          <ul className="-mx-2 space-y-1" data-view="list">
            {visible.map((entry) => (
              <ListItem key={entry.item.id} entry={entry} />
            ))}
          </ul>
        )}
      </div>

      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title={t('collection.filters')}>
        {available && (
          <div className="space-y-5">
            <ChipGroup
              label={t('collection.filter.format')}
              value={filters.format}
              options={available.formats.map((f) => ({ value: f, label: t(`format.${f}`) }))}
              onChange={(v) => setParam('format', v)}
            />
            <ChipGroup
              label={t('collection.filter.condition')}
              value={filters.condition}
              options={[
                ...available.conditions.map((g) => ({ value: g as Grade | 'none', label: g })),
                ...(available.ungraded ? [{ value: 'none' as const, label: t('item.notGraded') }] : []),
              ]}
              onChange={(v) => setParam('cond', v)}
            />
            <ChipGroup
              label={t('collection.filter.shelf')}
              value={filters.shelf}
              options={[
                ...available.shelves.map((s) => ({ value: s, label: s })),
                ...(available.noShelf && available.shelves.length ? [{ value: 'none', label: '—' }] : []),
              ]}
              onChange={(v) => setParam('shelf', v)}
            />
            <ChipGroup
              label={t('collection.filter.genre')}
              value={filters.genre}
              options={available.genres.map((g) => ({ value: g, label: g }))}
              onChange={(v) => setParam('genre', v)}
            />
            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  const next = new URLSearchParams(params)
                  ;['format', 'cond', 'shelf', 'genre'].forEach((k) => next.delete(k))
                  setParams(next, { replace: true })
                }}
              >
                {t('collection.filter.clear')}
              </button>
              <button type="button" className="btn-primary" onClick={() => setFiltersOpen(false)}>
                {t('collection.filter.apply')} ({visible.length})
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  )
}
