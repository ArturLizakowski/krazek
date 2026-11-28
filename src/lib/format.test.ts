import { describe, expect, it } from 'vitest'
import { amountToInput, formatMoney, parseAmount, sumByCurrency } from './format'

describe('format helpers', () => {
  it('parses Polish and English amounts', () => {
    expect(parseAmount('129,99')).toBe(129.99)
    expect(parseAmount('129.99')).toBe(129.99)
    expect(parseAmount(' 1 299,50 ')).toBe(1299.5)
    expect(parseAmount('1.299,50')).toBe(1299.5)
    expect(parseAmount('1,299.50')).toBe(1299.5)
    expect(parseAmount('1.299')).toBe(1299)
    expect(parseAmount('45')).toBe(45)
    expect(parseAmount('')).toBeUndefined()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('12,345')).toBe(12345)
    expect(parseAmount('-5')).toBeNull()
  })

  it('formats money per language', () => {
    expect(formatMoney({ amount: 129.99, currency: 'PLN' }, 'pl').replace(/\s/g, ' ')).toBe('129,99 zł')
    expect(formatMoney({ amount: 23.5, currency: 'EUR' }, 'en')).toBe('€23.50')
  })

  it('formats amounts for inputs', () => {
    expect(amountToInput(129.9, 'pl')).toBe('129,90')
    expect(amountToInput(45, 'en')).toBe('45')
    expect(amountToInput(undefined, 'pl')).toBe('')
  })

  it('sums per currency without float drift', () => {
    expect(
      sumByCurrency([
        { amount: 0.1, currency: 'PLN' },
        { amount: 0.2, currency: 'PLN' },
        undefined,
        { amount: 10, currency: 'EUR' },
      ]),
    ).toEqual([
      { currency: 'EUR', amount: 10 },
      { currency: 'PLN', amount: 0.3 },
    ])
  })
})

describe('displayCredit', async () => {
  const { displayCredit } = await import('./text')
  it('strips Discogs disambiguation numbers', () => {
    expect(displayCredit('Kali (15)')).toBe('Kali')
    expect(displayCredit('Mielzky, Dwa Sławy, Pers (3) & Returners')).toBe('Mielzky, Dwa Sławy, Pers & Returners')
    expect(displayCredit('Green (23) / Gres')).toBe('Green / Gres')
    expect(displayCredit('Peja*')).toBe('Peja')
    expect(displayCredit('Blink-182 (2)')).toBe('Blink-182')
  })
})
