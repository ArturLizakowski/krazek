import { describe, expect, it } from 'vitest'
import { en } from './en'
import { pl } from './pl'
import { createTranslator, detectLanguage } from './translate'

describe('i18n', () => {
  it('has the same keys in every language', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(pl).sort())
  })

  it('keeps placeholders consistent between languages', () => {
    const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const key of Object.keys(pl) as (keyof typeof pl)[]) {
      expect(placeholders(en[key]), key).toEqual(placeholders(pl[key]))
    }
  })

  it('interpolates variables', () => {
    const { t } = createTranslator('pl')
    expect(t('scan.status.found', { code: '123' })).toBe('Znaleziono kod 123')
  })

  it('applies Polish plural rules', () => {
    const { tp } = createTranslator('pl')
    expect(tp('collection.count', 1)).toBe('1 pozycja')
    expect(tp('collection.count', 3)).toBe('3 pozycje')
    expect(tp('collection.count', 5)).toBe('5 pozycji')
    expect(tp('collection.count', 22)).toBe('22 pozycje')
    expect(tp('collection.count', 272)).toBe('272 pozycje')
    expect(tp('collection.count', 275)).toBe('275 pozycji')
  })

  it('applies English plural rules', () => {
    const { tp } = createTranslator('en')
    expect(tp('collection.count', 1)).toBe('1 item')
    expect(tp('collection.count', 2)).toBe('2 items')
  })

  it('detects the language from the browser', () => {
    expect(detectLanguage(['pl-PL', 'en-US'])).toBe('pl')
    expect(detectLanguage(['en-GB'])).toBe('en')
    expect(detectLanguage(['de-DE'])).toBe('en')
  })
})
