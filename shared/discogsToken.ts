/**
 * Normalises a Discogs personal access token as people tend to paste it:
 * the bare token, `Discogs token=…`, a whole `Authorization:` header or even the
 * `curl … -H "Authorization: Discogs token=…"` example from the Discogs developer page.
 * Returns '' when there is no usable token (empty, or the YOUR_TOKEN placeholder).
 */
export function cleanDiscogsToken(raw: string | undefined | null): string {
  if (!raw) return ''
  const fromHeader = raw.match(/token\s*=\s*([A-Za-z0-9_-]+)/i)
  const token = (fromHeader ? fromHeader[1]! : raw).trim().replace(/^(['"])(.*)\1$/, '$2').trim()
  if (!token || /^your_?token$/i.test(token) || /\s/.test(token)) return ''
  return token
}
