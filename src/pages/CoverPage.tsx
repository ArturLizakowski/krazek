import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import type { CoverFormat, IdentifyResponse } from '../../shared/apiTypes'
import { describeApiError, isAbortError } from '../api'
import { FormatPicker } from '../components/FormatPicker'
import { ReleaseRow } from '../components/ReleaseRow'
import { ScanModeTabs } from '../components/ScanModeTabs'
import { ScreenHeader } from '../components/ScreenHeader'
import { ErrorState, OfflineState, Spinner } from '../components/StateViews'
import { CameraIcon, ImageIcon, SearchIcon } from '../components/icons'
import { compressImage, ImageDecodeError } from '../lib/image'
import { useApi } from '../state/api'
import { useT } from '../state/i18n'
import { useLibraryStatus } from '../state/library'
import { useOnline } from '../state/online'
import { useSettings } from '../state/settings'
import { CONNECT_LINK } from '../components/DemoNotice'

type Phase =
  | { name: 'idle' }
  | { name: 'preparing' }
  | { name: 'identifying' }
  | { name: 'done'; result: IdentifyResponse }
  | { name: 'error'; message: string }

function searchLink(format: CoverFormat, artist?: string | null, title?: string | null): string {
  const params = new URLSearchParams({ format })
  if (artist) params.set('artist', artist)
  if (title) params.set('title', title)
  return `/search?${params.toString()}`
}

export function CoverPage() {
  const { t } = useT()
  const api = useApi()
  const { settings } = useSettings()
  // Live mode without an Anthropic key: photos cannot be identified, say so up front.
  const needsKey = api.mode === 'live' && !settings.anthropicKey.trim()
  const online = useOnline()
  const status = useLibraryStatus()
  const [format, setFormat] = useState<CoverFormat>('vinyl')
  const [phase, setPhase] = useState<Phase>({ name: 'idle' })
  const [preview, setPreview] = useState<{ url: string; width: number; height: number } | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const galleryInput = useRef<HTMLInputElement>(null)

  useEffect(() => () => abortRef.current?.abort(), [])
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview.url) : undefined), [preview])

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = '' // allow picking the same file again
    if (!file) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setPhase({ name: 'preparing' })
    try {
      const compressed = await compressImage(file)
      if (controller.signal.aborted) return
      setPreview({ url: URL.createObjectURL(compressed.blob), width: compressed.width, height: compressed.height })
      setPhase({ name: 'identifying' })
      const result = await api.identify(compressed.blob, format, { signal: controller.signal })
      if (!controller.signal.aborted) setPhase({ name: 'done', result })
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) return
      const message = error instanceof ImageDecodeError ? t('error.unsupportedMedia') : describeApiError(t, error)
      setPhase({ name: 'error', message })
    }
  }

  const busy = phase.name === 'preparing' || phase.name === 'identifying'
  const identification = phase.name === 'done' ? phase.result.identification : null
  const candidates = phase.name === 'done' ? phase.result.candidates : []

  return (
    <>
      <ScreenHeader title={t('scan.title')} large />
      <ScanModeTabs />
      <div className="mx-auto max-w-3xl space-y-5 p-4">
        <FormatPicker value={format} onChange={setFormat} />

        <p className="text-sm text-muted">{t('cover.hint')}</p>

        {needsKey && (
          <p role="note" className="card p-3 text-sm" data-testid="cover-needs-key">
            {t('cover.needsKey')}{' '}
            <Link to={CONNECT_LINK} className="font-semibold text-accent underline underline-offset-2">
              {t('cover.needsKey.action')}
            </Link>
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            className="btn-primary"
            disabled={busy || !online || needsKey}
            onClick={() => cameraInput.current?.click()}
          >
            <CameraIcon size={20} /> {t('cover.takePhoto')}
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy || !online || needsKey}
            onClick={() => galleryInput.current?.click()}
          >
            <ImageIcon size={20} /> {t('cover.pickPhoto')}
          </button>
          <input
            ref={cameraInput}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="cover-camera-input"
            onChange={(e) => void onFile(e)}
          />
          <input
            ref={galleryInput}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="cover-gallery-input"
            onChange={(e) => void onFile(e)}
          />
        </div>

        {!online && phase.name !== 'done' && <OfflineState />}

        {preview && (
          <div className="flex items-start gap-4">
            <img
              src={preview.url}
              alt={t('cover.previewAlt')}
              className="size-28 shrink-0 rounded-2xl object-cover"
              data-testid="cover-preview"
              data-width={preview.width}
              data-height={preview.height}
            />
            <div className="min-w-0 flex-1" aria-live="polite">
              {busy && (
                <div className="flex items-center gap-3 pt-2">
                  <Spinner size={28} />
                  <span className="text-muted">
                    {phase.name === 'preparing' ? t('cover.preparing') : t('cover.identifying')}
                  </span>
                </div>
              )}
              {identification && (
                <div data-testid="identification">
                  <p className="text-xs font-semibold tracking-wide text-accent uppercase">{t('cover.recognized')}</p>
                  {identification.artist || identification.title ? (
                    <p className="mt-1 text-lg leading-snug font-semibold">
                      {[identification.artist, identification.title].filter(Boolean).join(' – ')}
                    </p>
                  ) : (
                    <p className="mt-1 text-muted">{t('cover.unknown')}</p>
                  )}
                  <p className="text-sm text-muted">
                    {t('cover.confidence', { percent: Math.round(identification.confidence * 100) })}
                  </p>
                  {identification.visibleText && (
                    <p className="mt-1 line-clamp-2 text-xs text-muted">
                      {t('cover.visibleText')}: {identification.visibleText}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {!preview && phase.name === 'preparing' && (
          <div className="flex justify-center py-6">
            <Spinner label={t('cover.preparing')} />
          </div>
        )}

        {phase.name === 'error' && <ErrorState message={phase.message} />}

        {phase.name === 'done' && candidates.length > 0 && (
          <section aria-labelledby="candidates-heading">
            <h2 id="candidates-heading" className="mb-2 font-semibold">
              {t('cover.candidates')}
            </h2>
            <ul className="-mx-2 space-y-1">
              {candidates.map((release) => (
                <ReleaseRow key={release.discogsId} release={release} status={status} source="cover" />
              ))}
            </ul>
            <p className="mt-4 text-center text-sm text-muted">
              {t('cover.notListed')}{' '}
              <Link
                className="font-semibold text-accent underline-offset-2 hover:underline"
                to={searchLink(format, identification?.artist, identification?.title)}
              >
                {t('cover.searchManually')}
              </Link>
            </p>
          </section>
        )}

        {phase.name === 'done' && candidates.length === 0 && (
          <div className="card p-6 text-center" data-state="empty">
            <h2 className="text-lg font-semibold">{t('cover.noMatch.title')}</h2>
            <p className="mt-1 text-muted">{api.mode === 'mock' ? t('demo.cover.empty') : t('cover.noMatch.body')}</p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Link className="btn-primary" to={searchLink(format, identification?.artist, identification?.title)}>
                <SearchIcon size={20} /> {t('cover.searchManually')}
              </Link>
              <button type="button" className="btn-secondary" onClick={() => galleryInput.current?.click()}>
                {t('cover.retake')}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
