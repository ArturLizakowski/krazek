import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useT } from '../state/i18n'
import { useToast } from '../state/toast'

/** Registers the service worker and offers a reload when a new version is waiting. */
export function UpdatePrompt() {
  const { t } = useT()
  const toast = useToast()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Check for updates every hour while the app stays open.
      if (registration) window.setInterval(() => void registration.update(), 60 * 60 * 1000)
    },
  })

  useEffect(() => {
    if (!needRefresh) return
    toast.show(t('update.available'), {
      durationMs: 0,
      action: { label: t('update.reload'), onClick: () => void updateServiceWorker(true) },
    })
    setNeedRefresh(false)
  }, [needRefresh, setNeedRefresh, t, toast, updateServiceWorker])

  useEffect(() => {
    if (!offlineReady) return
    toast.show(t('update.offlineReady'))
    setOfflineReady(false)
  }, [offlineReady, setOfflineReady, t, toast])

  return null
}
