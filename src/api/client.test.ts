import { describe, expect, it } from 'vitest'
import { createTranslator } from '../i18n/translate'
import { ApiError, describeApiError } from './client'
import { createApiClient } from './index'

describe('describeApiError', () => {
  const { t } = createTranslator('pl')
  it('translates known codes', () => {
    expect(describeApiError(t, new ApiError('rate_limited', '', { retryAfter: 30 }))).toBe(
      'Za dużo zapytań. Spróbuj ponownie za 30 s.',
    )
    expect(describeApiError(t, new ApiError('offline'))).toBe('Brak połączenia z internetem.')
    expect(describeApiError(t, new ApiError('unauthorized'))).toMatch(/sprawdź token Discogs/)
    expect(describeApiError(t, new ApiError('internal'))).toBe('Discogs zwrócił błąd. Spróbuj za chwilę.')
    expect(describeApiError(t, new Error('boom'))).toBe('Wystąpił nieoczekiwany błąd.')
  })
})

describe('createApiClient', () => {
  it('uses demo mode without a token and the live Discogs client with one', () => {
    expect(createApiClient({ discogsToken: '', anthropicKey: '' }).mode).toBe('mock')
    expect(createApiClient({ discogsToken: 'YOUR_TOKEN', anthropicKey: '' }).mode).toBe('mock')
    const live = createApiClient({ discogsToken: 'AbC123', anthropicKey: '' })
    expect(live.mode).toBe('live')
    expect(live.baseUrl).toBe('https://api.discogs.com')
  })
})
