import { describe, expect, it } from 'vitest'
import { cleanDiscogsToken } from './discogsToken'

describe('cleanDiscogsToken', () => {
  it('keeps a bare token', () => {
    expect(cleanDiscogsToken('  AbCdEf0123456789 ')).toBe('AbCdEf0123456789')
    expect(cleanDiscogsToken('"AbCdEf0123456789"')).toBe('AbCdEf0123456789')
  })

  it('extracts the token from a pasted header or curl example', () => {
    expect(cleanDiscogsToken('Discogs token=AbCdEf0123456789')).toBe('AbCdEf0123456789')
    expect(
      cleanDiscogsToken('curl https://api.discogs.com/oauth/identity -H "Authorization: Discogs token=AbCdEf0123456789"'),
    ).toBe('AbCdEf0123456789')
  })

  it('treats the placeholder and junk as missing', () => {
    expect(cleanDiscogsToken('curl https://api.discogs.com/oauth/identity -H "Authorization: Discogs token=YOUR_TOKEN"')).toBe('')
    expect(cleanDiscogsToken('YOUR_TOKEN')).toBe('')
    expect(cleanDiscogsToken('curl https://api.discogs.com/oauth/identity')).toBe('')
    expect(cleanDiscogsToken(undefined)).toBe('')
  })
})
