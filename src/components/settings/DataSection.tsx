import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { db, isStoragePersisted, requestPersistentStorage } from '../../db/db'
import { clearAllData, getCollectionEntries } from '../../db/repo'
import { createBackup, parseBackup, restoreBackup, type BackupFile } from '../../lib/backup'
import { collectionToCsv, importCollectionCsv } from '../../lib/csvCollection'
import { dateStamp, saveFile } from '../../lib/download'
import { useApi } from '../../state/api'
import { useEnrichment } from '../../state/enrichment'
import { useT } from '../../state/i18n'
import { useToast } from '../../state/toast'
import { ConfirmDialog, Sheet } from '../Sheet'
import { DownloadIcon, TrashIcon, UploadIcon } from '../icons'

export function DataSection() {
  const { t } = useT()
  const toast = useToast()
  const api = useApi()
  const { progress, start, stop } = useEnrichment()
  const jsonInput = useRef<HTMLInputElement>(null)
  const csvInput = useRef<HTMLInputElement>(null)
  const [pendingBackup, setPendingBackup] = useState<BackupFile | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [persisted, setPersisted] = useState<boolean | null | 'loading'>('loading')
  const [busy, setBusy] = useState(false)

  const pendingCount = useLiveQuery(() => db.releases.filter((r) => !r.fetchedAt).count())

  useEffect(() => {
    void isStoragePersisted().then(setPersisted)
  }, [])

  const fail = (error: unknown) =>
    toast.show(t('settings.import.error', { message: error instanceof Error ? error.message : String(error) }), {
      tone: 'error',
    })

  const exportJson = async () => {
    const backup = await createBackup()
    const name = `krazek-kopia-${dateStamp()}.json`
    const result = await saveFile(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }), name)
    if (result !== 'cancelled') toast.show(t('settings.export.done', { name }))
  }

  const exportCsv = async () => {
    const name = `krazek-kolekcja-${dateStamp()}.csv`
    const csv = collectionToCsv(await getCollectionEntries())
    const result = await saveFile(new Blob([csv], { type: 'text/csv;charset=utf-8' }), name)
    if (result !== 'cancelled') toast.show(t('settings.export.done', { name }))
  }

  const onJsonFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      setPendingBackup(parseBackup(await file.text()))
    } catch (error) {
      fail(error)
    }
  }

  const restore = async (mode: 'merge' | 'replace') => {
    if (!pendingBackup) return
    setBusy(true)
    try {
      const result = await restoreBackup(pendingBackup, mode)
      toast.show(t('settings.import.done', { items: result.collection, wishlist: result.wishlist }))
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
      setPendingBackup(null)
    }
  }

  const onCsvFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const result = await importCollectionCsv(await file.text())
      const message = t('settings.import.csvDone', { added: result.added, skipped: result.skipped })
      const errors = result.errors.length ? ` ${t('settings.import.csvErrors', { count: result.errors.length })}` : ''
      toast.show(message + errors, { durationMs: 6000 })
      void requestPersistentStorage().then(setPersisted)
      if (result.added > 0 && api.mode === 'live') void start()
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="data" className="card scroll-mt-20 space-y-4 p-4" aria-labelledby="settings-data">
      <h2 id="settings-data" className="font-semibold">
        {t('settings.data')}
      </h2>
      <p className="text-sm text-muted">{t('settings.data.hint')}</p>

      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" className="btn-secondary justify-start" onClick={() => void exportJson()}>
          <DownloadIcon size={20} /> {t('settings.exportJson')}
        </button>
        <button type="button" className="btn-secondary justify-start" onClick={() => jsonInput.current?.click()} disabled={busy}>
          <UploadIcon size={20} /> {t('settings.importJson')}
        </button>
        <button type="button" className="btn-secondary justify-start" onClick={() => void exportCsv()}>
          <DownloadIcon size={20} /> {t('settings.exportCsv')}
        </button>
        <button type="button" className="btn-secondary justify-start" onClick={() => csvInput.current?.click()} disabled={busy}>
          <UploadIcon size={20} /> {t('settings.importCsv')}
        </button>
      </div>
      <p className="text-xs text-muted">{t('settings.importCsv.hint')}</p>
      <input
        ref={jsonInput}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="import-json-input"
        onChange={(e) => void onJsonFile(e)}
      />
      <input
        ref={csvInput}
        type="file"
        accept="text/csv,.csv,text/plain"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="import-csv-input"
        onChange={(e) => void onCsvFile(e)}
      />

      <div className="space-y-2 border-t border-border pt-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-medium">{t('settings.enrich')}</p>
            <p className="text-sm text-muted" data-testid="enrich-status">
              {progress.running
                ? t('settings.enrich.running', { done: progress.done, total: progress.total })
                : progress.finished
                  ? t('settings.enrich.finished', { done: progress.done, failed: progress.failed })
                  : pendingCount
                    ? t('settings.enrich.pending', { count: pendingCount })
                    : t('settings.enrich.none')}
            </p>
          </div>
          {progress.running ? (
            <button type="button" className="btn-secondary shrink-0" onClick={stop}>
              {t('settings.enrich.stop')}
            </button>
          ) : (
            <button type="button" className="btn-secondary shrink-0" disabled={!pendingCount} onClick={() => void start()}>
              {t('settings.enrich.start')}
            </button>
          )}
        </div>
        <p className="text-xs text-muted">{t('settings.enrich.hint')}</p>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
        <div>
          <p className="font-medium">{t('settings.storage')}</p>
          <p className="text-sm text-muted" data-testid="storage-status">
            {persisted === 'loading'
              ? t('common.loading')
              : persisted === null
                ? t('settings.storage.unsupported')
                : persisted
                  ? t('settings.storage.persisted')
                  : t('settings.storage.notPersisted')}
          </p>
        </div>
        {persisted === false && (
          <button
            type="button"
            className="btn-secondary shrink-0"
            onClick={async () => {
              const granted = await requestPersistentStorage()
              setPersisted(granted)
              if (!granted) toast.show(t('settings.storage.denied'))
            }}
          >
            {t('settings.storage.request')}
          </button>
        )}
      </div>

      <div className="border-t border-border pt-4">
        <button type="button" className="btn-ghost w-full text-danger" onClick={() => setConfirmClear(true)}>
          <TrashIcon size={20} /> {t('settings.clear')}
        </button>
      </div>

      <Sheet open={pendingBackup !== null} onClose={() => setPendingBackup(null)} title={t('settings.import.modeTitle')}>
        <p className="text-muted">{t('settings.import.modeBody')}</p>
        {pendingBackup && (
          <p className="mt-2 text-sm">
            {t('settings.import.preview', { items: pendingBackup.collection.length, wishlist: pendingBackup.wishlist.length })}
          </p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={() => setPendingBackup(null)}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn-danger" disabled={busy} onClick={() => void restore('replace')}>
            {t('settings.import.replace')}
          </button>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void restore('merge')}>
            {t('settings.import.merge')}
          </button>
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirmClear}
        title={t('settings.clear.confirmTitle')}
        body={t('settings.clear.confirmBody')}
        confirmLabel={t('common.delete')}
        danger
        onCancel={() => setConfirmClear(false)}
        onConfirm={async () => {
          setConfirmClear(false)
          await clearAllData()
          toast.show(t('settings.clear.done'))
        }}
      />
    </section>
  )
}
