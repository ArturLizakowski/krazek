/** Deterministic placeholder cover art (SVG data URL) for mock mode. */

const PALETTES: [string, string, string][] = [
  ['#c2410c', '#7c2d12', '#fde7d9'],
  ['#0f766e', '#134e4a', '#ccfbf1'],
  ['#1d4ed8', '#1e3a8a', '#dbeafe'],
  ['#a21caf', '#581c87', '#fae8ff'],
  ['#ca8a04', '#713f12', '#fef9c3'],
  ['#be123c', '#4c0519', '#ffe4e6'],
  ['#334155', '#0f172a', '#e2e8f0'],
  ['#15803d', '#14532d', '#dcfce7'],
]

function hash(value: string): number {
  let h = 2166136261
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!)
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

export function placeholderCover(seed: number, artist: string, title: string): string {
  const h = hash(`${seed}:${artist}:${title}`)
  const [a, b, ink] = PALETTES[h % PALETTES.length]!
  const angle = h % 360
  const rings = Array.from({ length: 6 }, (_, i) => {
    const r = 60 + i * 22
    return `<circle cx="300" cy="300" r="${r}" fill="none" stroke="${ink}" stroke-opacity="0.12" stroke-width="2"/>`
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
<defs><linearGradient id="g" gradientTransform="rotate(${angle} .5 .5)"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect width="600" height="600" fill="url(#g)"/>${rings}
<text x="40" y="500" font-family="Helvetica, Arial, sans-serif" font-size="44" font-weight="700" fill="${ink}">${escapeXml(truncate(title, 22))}</text>
<text x="40" y="550" font-family="Helvetica, Arial, sans-serif" font-size="30" fill="${ink}" fill-opacity="0.85">${escapeXml(truncate(artist, 30))}</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
