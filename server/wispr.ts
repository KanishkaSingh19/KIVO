/**
 * Server-side Wispr Flow proxy. The org API key (WISPR_API_KEY) lives only on the
 * server (Vercel env var / .env.local) and is never sent to the browser.
 * Docs: https://api-docs.wisprflow.ai/rest_api_transcribe
 */
const WISPR_URL = 'https://platform-api.wisprflow.ai/api/v1/dash/api'
const ALLOWED_LANGS = new Set(['pa', 'hi', 'en'])
const MAX_AUDIO_B64 = 4_000_000 // ~90 s of 16 kHz mono 16-bit wav; keeps us under Vercel's 4.5 MB body limit

export interface ProxyResult { status: number; json: Record<string, unknown> }

function cleanKey(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/^Bearer\s+/i, '')
}

export function wisprStatus(apiKey: string | undefined): ProxyResult {
  return { status: 200, json: { configured: !!cleanKey(apiKey), provider: 'Wispr Flow' } }
}

export async function wisprTranscribe(body: unknown, apiKey: string | undefined): Promise<ProxyResult> {
  const key = cleanKey(apiKey)
  if (!key) return { status: 503, json: { detail: 'WISPR_API_KEY is not configured on the server' } }
  const b = (body ?? {}) as { audio?: unknown; language?: unknown; dictionary?: unknown }
  if (typeof b.audio !== 'string' || b.audio.length < 100) return { status: 400, json: { detail: 'No audio data provided' } }
  if (b.audio.length > MAX_AUDIO_B64) return { status: 413, json: { detail: 'Audio too long' } }

  const language = Array.isArray(b.language) ? b.language.filter((l): l is string => typeof l === 'string' && ALLOWED_LANGS.has(l)) : []
  const dictionary = Array.isArray(b.dictionary)
    ? b.dictionary.filter((w): w is string => typeof w === 'string' && w.length <= 60).slice(0, 300)
    : []

  const payload = {
    audio: b.audio,
    language: language.length ? language : ['pa', 'hi', 'en'],
    context: {
      app: { name: 'Kivo', type: 'other' },
      // Kivo's domain vocabulary: village names, trades, common Punjabi/Hindi/English repair words
      dictionary_context: dictionary,
    },
  }

  let r: Response
  try {
    r = await fetch(WISPR_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    return { status: 502, json: { detail: 'Could not reach Wispr Flow' } }
  }
  const data = (await r.json().catch(() => ({}))) as Record<string, unknown>
  if (!r.ok) return { status: r.status, json: { detail: typeof data.detail === 'string' ? data.detail : `Wispr Flow error ${r.status}` } }
  return {
    status: 200,
    json: { text: data.text ?? '', detected_language: data.detected_language ?? '', total_time: data.total_time ?? null, id: data.id ?? null },
  }
}
