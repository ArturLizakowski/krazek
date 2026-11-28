/** Minimal RFC 4180 CSV parser/writer: quoted fields, embedded newlines, "" escapes, BOM, CRLF. */

export function parseCsv(text: string, delimiter?: string): string[][] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const sep = delimiter ?? detectDelimiter(input)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < input.length; i++) {
    const char = input[i]!
    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i++
        } else inQuotes = false
      } else field += char
      continue
    }
    if (char === '"' && field === '') inQuotes = true
    else if (char === sep) {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += char
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  // Drop fully empty lines.
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''))
}

/** Comma unless the header line has more semicolons (Excel in Polish locale exports with ";"). */
export function detectDelimiter(text: string): ',' | ';' {
  let inQuotes = false
  let commas = 0
  let semicolons = 0
  for (const char of text) {
    if (char === '"') inQuotes = !inQuotes
    else if (!inQuotes && (char === '\n' || char === '\r')) break
    else if (!inQuotes && char === ',') commas++
    else if (!inQuotes && char === ';') semicolons++
  }
  return semicolons > commas ? ';' : ','
}

/** Rows as objects keyed by the header row. */
export function csvToObjects(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const [header, ...body] = parseCsv(text)
  const headers = (header ?? []).map((h) => h.trim())
  const rows = body.map((cells) => Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? ''])))
  return { headers, rows }
}

function escapeCell(value: unknown): string {
  const text = value === undefined || value === null ? '' : String(value)
  return /[",\r\n]/.test(text) || /^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** CSV with a UTF-8 BOM so Excel detects the encoding (Polish characters). */
export function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const lines = [headers, ...rows].map((row) => row.map(escapeCell).join(','))
  return `﻿${lines.join('\r\n')}\r\n`
}
