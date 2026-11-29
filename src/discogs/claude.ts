import type { CoverFormat, Identification } from '../../shared/apiTypes'
import { ApiError } from '../api/client'
import { fetchWithTimeout } from './http'

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages'
const ANTHROPIC_VERSION = '2023-06-01'
/** Cheapest current Claude model with image input; enough to read a cover. */
export const DEFAULT_CLAUDE_MODEL = 'claude-haiku-4-5'

const FORMAT_DESCRIPTION: Record<CoverFormat, string> = {
  vinyl: 'a vinyl record (LP/EP/single) sleeve',
  cd: 'a CD case or digipak',
  cassette: 'a cassette J-card',
}

const TOOL = {
  name: 'report_release',
  description: 'Report the music release shown on the cover photo.',
  input_schema: {
    type: 'object',
    properties: {
      artist: {
        type: ['string', 'null'],
        description: 'Main artist or band name exactly as printed, or null if unknown.',
      },
      title: {
        type: ['string', 'null'],
        description: 'Album/release title exactly as printed, or null if unknown.',
      },
      confidence: {
        type: 'number',
        minimum: 0,
        maximum: 1,
        description: 'How sure you are that artist AND title are correct (0..1).',
      },
      visibleText: {
        type: 'string',
        description: 'All legible text on the cover, in reading order, separated by " | ". Empty string if none.',
      },
    },
    required: ['artist', 'title', 'confidence', 'visibleText'],
  },
} as const

export interface IdentifyCoverInput {
  apiKey: string
  model?: string
  imageBase64: string
  mediaType: string
  format: CoverFormat
  fetchImpl?: typeof fetch
  timeoutMs?: number
  signal?: AbortSignal
}

interface MessagesResponse {
  content?: { type: string; name?: string; input?: Record<string, unknown> }[]
}

function asNullableString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed && trimmed.toLowerCase() !== 'unknown' ? trimmed : null
}

export function parseIdentification(input: Record<string, unknown> | undefined): Identification {
  const confidence = typeof input?.confidence === 'number' ? Math.min(1, Math.max(0, input.confidence)) : 0
  return {
    artist: asNullableString(input?.artist),
    title: asNullableString(input?.title),
    confidence: Math.round(confidence * 100) / 100,
    visibleText: typeof input?.visibleText === 'string' ? input.visibleText.trim().slice(0, 500) : '',
  }
}

/**
 * Asks Claude (vision) to read artist and title from a cover photo, directly from the browser
 * with the user's own API key (Anthropic allows this with the direct-browser-access header).
 */
export async function identifyCover(options: IdentifyCoverInput): Promise<Identification> {
  const fetchImpl = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args))
  const body = {
    model: options.model ?? DEFAULT_CLAUDE_MODEL,
    max_tokens: 1024,
    tools: [TOOL],
    tool_choice: { type: 'tool', name: TOOL.name },
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: options.mediaType, data: options.imageBase64 },
          },
          {
            type: 'text',
            text:
              `This photo shows ${FORMAT_DESCRIPTION[options.format]}. Identify the release: the main artist and the ` +
              'release title. Use only what is printed on the cover or what you recognise with high certainty from the ' +
              'artwork. Do not guess: use null when unsure. Report via the report_release tool.',
          },
        ],
      },
    ],
  }

  const response = await fetchWithTimeout(
    fetchImpl,
    ANTHROPIC_URL,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': options.apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify(body),
    },
    options.timeoutMs ?? 45_000,
    options.signal,
  )

  if (response.status === 401) throw new ApiError('unauthorized', 'Anthropic rejected the API key', { status: 401 })
  if (response.status === 429) throw new ApiError('rate_limited', 'Vision model is busy', { status: 429, retryAfter: 30 })
  if (!response.ok) {
    throw new ApiError('upstream_error', `Vision model returned HTTP ${response.status}`, { status: response.status })
  }

  const data = (await response.json()) as MessagesResponse
  const toolUse = data.content?.find((block) => block.type === 'tool_use' && block.name === TOOL.name)
  return parseIdentification(toolUse?.input)
}
