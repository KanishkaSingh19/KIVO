import { describe, it, expect, vi, afterEach } from 'vitest'
import { wisprStatus, wisprTranscribe } from '../../../server/wispr'

afterEach(() => vi.unstubAllGlobals())
const audio = 'U'.repeat(200)

describe('Wispr Flow server proxy', () => {
  it('reports configuration', () => {
    expect(wisprStatus(undefined).json.configured).toBe(false)
    expect(wisprStatus('fl-abc').json.configured).toBe(true)
  })
  it('refuses without a key', async () => {
    expect((await wisprTranscribe({ audio }, '')).status).toBe(503)
  })
  it('forwards audio, languages and dictionary_context with the Bearer key', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'x', text: 'Sanaur vich motor kharab hai', detected_language: 'pa', total_time: 400 }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const r = await wisprTranscribe({ audio, language: ['pa', 'hi', 'en', 'xx'], dictionary: ['Sanaur', 'Dakala'] }, 'Bearer fl-secret')
    expect(r.status).toBe(200)
    expect(r.json.text).toBe('Sanaur vich motor kharab hai')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://platform-api.wisprflow.ai/api/v1/dash/api')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer fl-secret')
    const sent = JSON.parse(init.body as string)
    expect(sent.language).toEqual(['pa', 'hi', 'en'])
    expect(sent.context.dictionary_context).toEqual(['Sanaur', 'Dakala'])
    expect(sent.context.app).toEqual({ name: 'Kivo', type: 'other' })
  })
  it('passes Wispr errors through without leaking the key', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ detail: 'Invalid token format' }), { status: 401 })))
    const r = await wisprTranscribe({ audio }, 'fl-secret')
    expect(r.status).toBe(401)
    expect(JSON.stringify(r.json)).not.toContain('fl-secret')
  })
})
