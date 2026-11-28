import { useLiveQuery } from 'dexie-react-hooks'
import { useId, useState, type FormEvent } from 'react'
import { db } from '../db/db'
import type { CollectionItemInput } from '../db/repo'
import { GRADES, SLEEVE_GRADES, type CollectionItem, type Grade, type SleeveGrade } from '../db/types'
import { amountToInput, parseAmount, PURCHASE_CURRENCIES } from '../lib/format'
import { useT } from '../state/i18n'
import { useSettings } from '../state/settings'

interface ItemFormProps {
  initial?: CollectionItem
  submitLabel: string
  onSubmit: (input: CollectionItemInput) => Promise<void> | void
  onCancel?: () => void
}

/** Fields of one physical copy: Goldmine grades, purchase price, note, shelf, colour, date. */
export function ItemForm({ initial, submitLabel, onSubmit, onCancel }: ItemFormProps) {
  const { t, lang } = useT()
  const { settings } = useSettings()
  const id = useId()
  const [media, setMedia] = useState<Grade | ''>(initial?.mediaCondition ?? '')
  const [sleeve, setSleeve] = useState<SleeveGrade | ''>(initial?.sleeveCondition ?? '')
  const [price, setPrice] = useState(amountToInput(initial?.purchasePrice?.amount, lang))
  const [currency, setCurrency] = useState(initial?.purchasePrice?.currency ?? settings.purchaseCurrency)
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [shelf, setShelf] = useState(initial?.shelf ?? '')
  const [position, setPosition] = useState(initial?.shelfPosition ? String(initial.shelfPosition) : '')
  const [color, setColor] = useState(initial?.color ?? '')
  const [date, setDate] = useState(initial?.purchaseDate ?? '')
  const [errors, setErrors] = useState<{ price?: boolean; position?: boolean }>({})
  const [saving, setSaving] = useState(false)

  const suggestions = useLiveQuery(async () => {
    const items = await db.collection.toArray()
    const shelves = [...new Set(items.map((i) => i.shelf).filter((s): s is string => Boolean(s)))].sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    )
    const colors = [...new Set(items.map((i) => i.color).filter((c): c is string => Boolean(c)))].sort()
    return { shelves, colors }
  })

  const currencies = PURCHASE_CURRENCIES.includes(currency) ? PURCHASE_CURRENCIES : [currency, ...PURCHASE_CURRENCIES]

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const amount = parseAmount(price)
    const pos = position.trim() ? Number(position) : undefined
    const nextErrors = {
      price: amount === null,
      position: pos !== undefined && (!Number.isInteger(pos) || pos < 1),
    }
    setErrors(nextErrors)
    if (nextErrors.price || nextErrors.position) return

    setSaving(true)
    try {
      await onSubmit({
        mediaCondition: media || undefined,
        sleeveCondition: sleeve || undefined,
        purchasePrice: amount !== undefined && amount !== null ? { amount, currency } : undefined,
        notes: notes.trim(),
        shelf: shelf.trim() || undefined,
        shelfPosition: pos,
        color: color.trim() || undefined,
        purchaseDate: date || undefined,
      })
    } finally {
      setSaving(false)
    }
  }

  const hasMore = Boolean(initial?.shelf || initial?.shelfPosition || initial?.color || initial?.purchaseDate)

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">{t('item.media')}</span>
          <select className="input" value={media} onChange={(e) => setMedia(e.target.value as Grade | '')}>
            <option value="">{t('item.notGraded')}</option>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                {t(`grade.${g}`)}
              </option>
            ))}
          </select>
          {media && <span className="mt-1 block text-xs text-muted">{t(`grade.desc.${media}`)}</span>}
        </label>
        <label className="block">
          <span className="field-label">{t('item.sleeve')}</span>
          <select className="input" value={sleeve} onChange={(e) => setSleeve(e.target.value as SleeveGrade | '')}>
            <option value="">{t('item.notGraded')}</option>
            {SLEEVE_GRADES.map((g) => (
              <option key={g} value={g}>
                {t(`grade.${g}`)}
              </option>
            ))}
          </select>
          {sleeve && <span className="mt-1 block text-xs text-muted">{t(`grade.desc.${sleeve}`)}</span>}
        </label>
      </div>

      <div className="flex gap-2">
        <label className="block flex-1">
          <span className="field-label">{t('item.price')}</span>
          <input
            className="input"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={price}
            aria-invalid={errors.price}
            aria-describedby={errors.price ? `${id}-price-error` : undefined}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <label className="block w-28">
          <span className="field-label">{t('item.currency')}</span>
          <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>
      {errors.price && (
        <p id={`${id}-price-error`} className="-mt-2 text-sm text-danger" role="alert">
          {t('item.priceInvalid')}
        </p>
      )}

      <label className="block">
        <span className="field-label">{t('item.notes')}</span>
        <textarea
          className="input min-h-24 py-3"
          rows={3}
          placeholder={t('item.notesPlaceholder')}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>

      <details className="group rounded-2xl border border-border" open={hasMore}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 font-medium">
          {t('item.moreFields')}
          <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-180">
            ▾
          </span>
        </summary>
        <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">{t('item.shelf')}</span>
            <input
              className="input"
              list={`${id}-shelves`}
              autoComplete="off"
              value={shelf}
              onChange={(e) => setShelf(e.target.value)}
            />
            <datalist id={`${id}-shelves`}>
              {suggestions?.shelves.map((s) => <option key={s} value={s} aria-label={s} />)}
            </datalist>
          </label>
          <label className="block">
            <span className="field-label">{t('item.position')}</span>
            <input
              className="input"
              inputMode="numeric"
              autoComplete="off"
              value={position}
              aria-invalid={errors.position}
              onChange={(e) => setPosition(e.target.value.replace(/\D/g, ''))}
            />
            {errors.position && (
              <span className="mt-1 block text-sm text-danger" role="alert">
                {t('item.positionInvalid')}
              </span>
            )}
          </label>
          <label className="block">
            <span className="field-label">{t('item.color')}</span>
            <input
              className="input"
              list={`${id}-colors`}
              autoComplete="off"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
            <datalist id={`${id}-colors`}>
              {suggestions?.colors.map((c) => <option key={c} value={c} aria-label={c} />)}
            </datalist>
          </label>
          <label className="block">
            <span className="field-label">{t('item.date')}</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
      </details>

      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            {t('common.cancel')}
          </button>
        )}
        <button type="submit" className="btn-primary" disabled={saving}>
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
