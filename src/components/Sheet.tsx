import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useT } from '../state/i18n'
import { CloseIcon } from './icons'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** Accessible role: dialogs with destructive confirmations use "alertdialog". */
  role?: 'dialog' | 'alertdialog'
}

/**
 * Modal sheet built on the native <dialog>: focus trap, Escape to close and an inert
 * background for free. Bottom sheet on phones, centred card on wider screens.
 */
export function Sheet({ open, onClose, title, children, role = 'dialog' }: SheetProps) {
  const { t } = useT()
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  // A click on the backdrop targets the <dialog> element itself (keyboard users have Escape).
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const onClick = (event: MouseEvent) => {
      if (event.target === dialog) onClose()
    }
    dialog.addEventListener('click', onClick)
    return () => dialog.removeEventListener('click', onClick)
  }, [onClose])

  // Prevent the page behind from scrolling (iOS ignores the inert background for touch scroll).
  useEffect(() => {
    if (!open) return
    const main = document.getElementById('main')
    const previous = main?.style.overflow
    if (main) main.style.overflow = 'hidden'
    return () => {
      if (main) main.style.overflow = previous ?? ''
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      role={role}
      aria-labelledby={titleId}
      onClose={onClose}
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg overflow-hidden rounded-t-3xl bg-surface p-0 text-text shadow-2xl sm:my-auto sm:rounded-3xl"
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col">
          <div className="flex items-center gap-2 border-b border-border px-4 py-2">
            <h2 id={titleId} className="flex-1 text-lg font-semibold">
              {title}
            </h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
              <CloseIcon />
            </button>
          </div>
          <div
            className="overflow-y-auto overscroll-contain px-4 pt-4"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1rem)' }}
          >
            {children}
          </div>
        </div>
      )}
    </dialog>
  )
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
  danger,
}: {
  open: boolean
  title: string
  body: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  danger?: boolean
}) {
  const { t } = useT()
  return (
    <Sheet open={open} onClose={onCancel} title={title} role="alertdialog">
      <p className="text-muted">{body}</p>
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onCancel}>
          {t('common.cancel')}
        </button>
        <button type="button" className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  )
}
