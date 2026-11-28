import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ManualBarcodeForm } from '../components/ManualBarcodeForm'
import { ScanModeTabs } from '../components/ScanModeTabs'
import { ScreenHeader } from '../components/ScreenHeader'
import { AlertIcon, BarcodeIcon, KeyboardIcon, TorchIcon } from '../components/icons'
import { isIOS, vibrate } from '../lib/platform'
import { useBarcodeScanner } from '../scanner/useBarcodeScanner'
import { useCamera, type CameraStatus } from '../scanner/useCamera'
import { useT } from '../state/i18n'
import { useSettings } from '../state/settings'
import type { MessageKey } from '../i18n/translate'

const PROBLEMS: Partial<Record<CameraStatus, { title: MessageKey; body: MessageKey }>> = {
  denied: { title: 'scan.camera.denied.title', body: 'scan.camera.denied.body' },
  unavailable: { title: 'scan.camera.unavailable.title', body: 'scan.camera.unavailable.body' },
  insecure: { title: 'scan.camera.insecure.title', body: 'scan.camera.insecure.body' },
  error: { title: 'scan.camera.error.title', body: 'scan.camera.unavailable.body' },
}

export function ScanPage() {
  const { t } = useT()
  const navigate = useNavigate()
  const { settings, update } = useSettings()
  const videoRef = useRef<HTMLVideoElement>(null)
  const camera = useCamera(videoRef)
  const [manualOpen, setManualOpen] = useState(false)
  const [found, setFound] = useState<string | null>(null)

  const lookUp = useCallback(
    (code: string) => {
      void navigate(`/scan/results?barcode=${encodeURIComponent(code)}`)
    },
    [navigate],
  )

  const onDetected = useCallback(
    (code: string) => {
      setFound(code)
      vibrate(60)
      camera.stop()
      lookUp(code)
    },
    [camera, lookUp],
  )

  const { decoder } = useBarcodeScanner(videoRef, camera.status === 'active', onDetected)

  // Remember a granted permission so the scanner starts by itself next time.
  useEffect(() => {
    if (camera.status === 'active' && !settings.cameraGranted) void update('cameraGranted', true)
    if (camera.status === 'denied' && settings.cameraGranted) void update('cameraGranted', false)
  }, [camera.status, settings.cameraGranted, update])

  // Auto-start once per visit if permission was granted before; later starts are explicit.
  const { start } = camera
  const autoStarted = useRef(false)
  useEffect(() => {
    if (autoStarted.current) return
    autoStarted.current = true
    if (settings.cameraGranted) void start()
  }, [settings.cameraGranted, start])

  const problem = PROBLEMS[camera.status] ?? (decoder === 'error' ? { title: 'scan.camera.error.title' as const, body: 'scan.decoderError' as const } : null)
  const live = camera.status === 'active' || camera.status === 'starting'

  let statusText = t('scan.hint')
  if (camera.status === 'starting') statusText = t('scan.status.starting')
  else if (camera.status === 'active' && decoder === 'loading') statusText = t('scan.status.loadingDecoder')
  else if (camera.status === 'active' && decoder === 'ready') statusText = t('scan.status.scanning')
  if (found) statusText = t('scan.status.found', { code: found })

  return (
    <>
      <ScreenHeader title={t('scan.title')} large />
      <ScanModeTabs />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-black" data-camera-status={camera.status}>
          <video
            ref={videoRef}
            className={`h-full w-full object-cover ${live ? '' : 'invisible'}`}
            playsInline
            muted
            autoPlay
            aria-label={t('scan.videoLabel')}
          />
          {live ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
              <div className="relative h-2/5 w-4/5 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
                <div className="animate-scan-line absolute inset-x-3 top-1/2 h-0.5 rounded bg-accent shadow-[0_0_12px_2px] shadow-accent" />
              </div>
            </div>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-white">
              {problem ? (
                <>
                  <AlertIcon size={40} />
                  <div role="alert">
                    <p className="text-lg font-semibold">{t(problem.title)}</p>
                    <p className="mt-1 text-sm text-white/80">{t(problem.body)}</p>
                    {camera.status === 'denied' && isIOS() && (
                      <p className="mt-2 text-sm text-white/80">{t('scan.camera.denied.ios')}</p>
                    )}
                  </div>
                  {(camera.status === 'denied' || camera.status === 'error') && (
                    <button type="button" className="btn-secondary" onClick={() => void camera.start()}>
                      {t('common.retry')}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <BarcodeIcon size={56} />
                  <button type="button" className="btn-primary" onClick={() => void camera.start()}>
                    {t('scan.startCamera')}
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <p className="text-center text-sm text-muted" aria-live="polite" data-testid="scan-status">
          {statusText}
        </p>

        <div className="flex flex-wrap justify-center gap-2">
          {live && (
            <button type="button" className="btn-secondary" onClick={camera.stop}>
              {t('scan.stopCamera')}
            </button>
          )}
          {camera.torchSupported && (
            <button
              type="button"
              className="btn-secondary"
              aria-pressed={camera.torchOn}
              onClick={() => void camera.toggleTorch()}
            >
              <TorchIcon size={20} /> {t('scan.torch')}
            </button>
          )}
          {!manualOpen && (
            <button type="button" className="btn-ghost" onClick={() => setManualOpen(true)}>
              <KeyboardIcon size={20} /> {t('scan.manual')}
            </button>
          )}
        </div>

        {(manualOpen || problem) && (
          <div className="card p-4">
            <ManualBarcodeForm onSubmit={lookUp} autoFocus={manualOpen} />
          </div>
        )}
      </div>
    </>
  )
}
