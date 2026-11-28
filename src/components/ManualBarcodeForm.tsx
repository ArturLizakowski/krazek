import { useId, useState, type FormEvent } from 'react'
import { digitsOnly, isValidGtin } from '../../shared/barcode'
import { useT } from '../state/i18n'

/** Typed barcode entry with check-digit validation (EAN-13, UPC-A, EAN-8). */
export function ManualBarcodeForm({ onSubmit, autoFocus }: { onSubmit: (code: string) => void; autoFocus?: boolean }) {
  const { t } = useT()
  const id = useId()
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const code = digitsOnly(value)
    if (![8, 12, 13].includes(code.length) || !isValidGtin(code)) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    onSubmit(code)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-2">
      <label htmlFor={id} className="field-label">
        {t('scan.manual.label')}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          className="input font-mono tracking-wider"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="search"
          autoFocus={autoFocus}
          placeholder={t('scan.manual.placeholder')}
          value={value}
          maxLength={20}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(e) => {
            setValue(e.target.value)
            if (invalid) setInvalid(false)
          }}
        />
        <button type="submit" className="btn-primary shrink-0">
          {t('scan.manual.submit')}
        </button>
      </div>
      {invalid && (
        <p id={`${id}-error`} className="text-sm text-danger" role="alert">
          {t('scan.manual.invalid')}
        </p>
      )}
    </form>
  )
}
