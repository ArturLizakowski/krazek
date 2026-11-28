import type { CoverFormat } from '../../shared/apiTypes'
import { useT } from '../state/i18n'

const FORMATS: CoverFormat[] = ['vinyl', 'cd', 'cassette']

/** LP / CD / cassette choice as a segmented radio group (native radios for accessibility). */
export function FormatPicker({ value, onChange }: { value: CoverFormat; onChange: (format: CoverFormat) => void }) {
  const { t } = useT()
  return (
    <fieldset>
      <legend className="field-label">{t('cover.format')}</legend>
      <div className="grid grid-cols-3 gap-2">
        {FORMATS.map((format) => (
          <label
            key={format}
            className={`flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border text-base font-semibold transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-accent ${
              value === format ? 'border-accent bg-accent-soft text-accent-strong' : 'border-border bg-surface'
            }`}
          >
            <input
              type="radio"
              name="cover-format"
              value={format}
              checked={value === format}
              onChange={() => onChange(format)}
              className="sr-only"
            />
            {t(`format.pick.${format}`)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
