import type { Lang } from './types'
import type { RecognizeHandlers, SpeechErrorKind, SpeechProvider, SpeechSession } from './speech'
import { contextualVocabulary } from './vocab'

/**
 * Wispr Flow speech-to-text (primary provider).
 * Browser records the mic → 16 kHz mono 16-bit WAV → base64 → POST /api/transcribe
 * (our server function adds the Wispr API key and forwards to Wispr Flow's REST API,
 * with Kivo's village/trade vocabulary as `dictionary_context`).
 */

export interface WisprMeta { detected_language?: string; total_time?: number | null; id?: string | null }

class WisprError extends Error { constructor(public kind: SpeechErrorKind, msg: string) { super(msg) } }

let lastMeta: WisprMeta = {}
let lastError = ''
export const wisprLastMeta = () => lastMeta
export const wisprLastError = () => lastError

/** Ask the server whether WISPR_API_KEY is set. */
export async function wisprConfigured(): Promise<boolean> {
  try {
    const r = await fetch('/api/transcribe', { method: 'GET', cache: 'no-store' })
    if (!r.ok) return false
    const j = (await r.json()) as { configured?: boolean }
    return !!j.configured
  } catch {
    return false
  }
}

const LANG_CODES: Record<Lang, string[]> = {
  // Mixed speech is normal: allow all three, selected language first.
  'pa-IN': ['pa', 'hi', 'en'],
  'hi-IN': ['hi', 'pa', 'en'],
  'en-IN': ['en', 'hi', 'pa'],
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Decode any recorded blob and re-encode as 16 kHz mono 16-bit PCM WAV (what Wispr expects). */
async function toWav16k(blob: Blob): Promise<string> {
  const ac = new AudioContext()
  const decoded = await ac.decodeAudioData(await blob.arrayBuffer())
  void ac.close()
  const length = Math.max(1, Math.ceil(decoded.duration * 16000))
  const off = new OfflineAudioContext(1, length, 16000)
  const src = off.createBufferSource()
  src.buffer = decoded
  src.connect(off.destination)
  src.start()
  const pcm = (await off.startRendering()).getChannelData(0)
  const buf = new ArrayBuffer(44 + pcm.length * 2)
  const v = new DataView(buf)
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, pcm.length * 2, true)
  for (let i = 0; i < pcm.length; i++) {
    const x = Math.max(-1, Math.min(1, pcm[i]))
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true)
  }
  return toBase64(buf)
}

async function transcribe(audio: string, lang: Lang): Promise<{ text: string } & WisprMeta> {
  let r: Response
  try {
    r = await fetch('/api/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audio, language: LANG_CODES[lang], dictionary: contextualVocabulary() }),
    })
  } catch {
    throw new WisprError('network', 'Network error reaching /api/transcribe')
  }
  const j = (await r.json().catch(() => ({}))) as { text?: string; detail?: string } & WisprMeta
  if (!r.ok) throw new WisprError(r.status === 503 ? 'other' : r.status >= 500 ? 'network' : 'other', j.detail ?? `HTTP ${r.status}`)
  return { text: j.text ?? '', detected_language: j.detected_language, total_time: j.total_time, id: j.id }
}

export const wisprProvider: SpeechProvider = {
  name: 'Wispr Flow',
  isSupported: () =>
    typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined' && typeof OfflineAudioContext !== 'undefined',

  start(lang: Lang, h: RecognizeHandlers): SpeechSession {
    let aborted = false
    let stopped = false
    let heardSpeech = false
    let stream: MediaStream | null = null
    let rec: MediaRecorder | null = null
    let ctx: AudioContext | null = null
    let timer: ReturnType<typeof setInterval> | undefined
    const chunks: Blob[] = []
    const t0 = performance.now()

    const release = () => {
      if (timer) clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
      void ctx?.close().catch(() => {})
    }

    const finish = async () => {
      release()
      if (aborted) return h.onEnd()
      const blob = new Blob(chunks, { type: rec?.mimeType || 'audio/webm' })
      if (!heardSpeech || blob.size < 800) { h.onError('no-speech'); return h.onEnd() }
      try {
        h.onInterim('⏳ Wispr Flow…')
        const wav = await toWav16k(blob)
        const res = await transcribe(wav, lang)
        lastMeta = { detected_language: res.detected_language, total_time: res.total_time, id: res.id }
        lastError = ''
        if (!res.text.trim()) h.onError('no-match')
        else h.onFinal([res.text.trim()])
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e)
        h.onError(e instanceof WisprError ? e.kind : 'other')
      }
      h.onEnd()
    }

    const stop = () => {
      if (stopped) return
      stopped = true
      if (rec && rec.state !== 'inactive') rec.stop()
    }

    navigator.mediaDevices
      .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then((s) => {
        stream = s
        if (aborted || stopped) { release(); return h.onEnd() }
        rec = new MediaRecorder(s)
        rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
        rec.onstop = () => void finish()
        rec.start(250)

        // Simple voice-activity detection: stop ~1.3 s after the user stops talking.
        ctx = new AudioContext()
        const an = ctx.createAnalyser()
        an.fftSize = 1024
        ctx.createMediaStreamSource(s).connect(an)
        const buf = new Float32Array(an.fftSize)
        let lastLoud = performance.now()
        timer = setInterval(() => {
          an.getFloatTimeDomainData(buf)
          let sum = 0
          for (const x of buf) sum += x * x
          const rms = Math.sqrt(sum / buf.length)
          const now = performance.now()
          if (rms > 0.018) { heardSpeech = true; lastLoud = now }
          if (heardSpeech && now - lastLoud > 1300) stop()
          else if (!heardSpeech && now - t0 > 7000) stop()
          else if (now - t0 > 20000) stop()
        }, 100)
      })
      .catch((err: { name?: string }) => {
        h.onError(err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'not-allowed' : 'audio-capture')
        h.onEnd()
      })

    return {
      stop,
      abort: () => { aborted = true; if (rec && rec.state !== 'inactive') rec.stop(); else release() },
    }
  },
}
