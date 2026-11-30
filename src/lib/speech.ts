import type { Lang } from './types'
import { contextualVocabulary } from './vocab'

/* ------------------------------------------------------------------------
 * Speech-to-text. Pluggable `SpeechProvider` interface:
 *   - Wispr Flow (src/lib/wispr.ts) — primary, via our /api/transcribe server function
 *   - Web Speech API (below) — fallback when Wispr is not configured or fails
 * --------------------------------------------------------------------- */

export type SpeechErrorKind = 'no-speech' | 'no-match' | 'not-allowed' | 'service-off' | 'unsupported' | 'network' | 'audio-capture' | 'aborted' | 'other'

/**
 * Safari and every iPhone browser use Apple's recognizer (WebKit). It understands Hindi but not
 * Punjabi, so Punjabi requests are heard with the Hindi recognizer there; Kivo's parser reads
 * Devanagari and romanized Punjabi/Hindi alike.
 */
export const isAppleWebKit = typeof navigator !== 'undefined' &&
  ((/AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg|Android/.test(navigator.userAgent)) || /CriOS|FxiOS|EdgiOS/.test(navigator.userAgent))

/** Languages the device's recognizer refused at runtime; we fall back to Hindi for those. */
const refusedLangs = new Set<string>()
export const recognitionLang = (lang: Lang): string =>
  lang === 'pa-IN' && (isAppleWebKit || refusedLangs.has('pa-IN')) ? 'hi-IN' : lang

export interface RecognizeHandlers {
  onInterim: (text: string) => void
  onFinal: (alternatives: string[]) => void
  onError: (kind: SpeechErrorKind) => void
  onEnd: () => void
}

export interface SpeechSession { stop: () => void; abort: () => void }

export interface SpeechProvider {
  readonly name: string
  isSupported(): boolean
  start(lang: Lang, h: RecognizeHandlers): SpeechSession
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const SR: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : undefined

export const webSpeechProvider: SpeechProvider = {
  name: 'Web Speech API',
  isSupported: () => !!SR,
  start(lang, h) {
    const rec = new SR()
    const recLang = recognitionLang(lang)
    rec.lang = recLang
    rec.interimResults = true
    rec.continuous = false
    rec.maxAlternatives = 3
    // Contextual biasing: newer Chromium exposes `phrases` (SpeechRecognitionPhrase).
    // Feature-detected; silently skipped where unavailable.
    try {
      const Phrase = (window as any).SpeechRecognitionPhrase
      if (Phrase && 'phrases' in rec) rec.phrases = contextualVocabulary().slice(0, 100).map((p) => new Phrase(p, 3.0))
    } catch { /* not supported */ }

    let gotFinal = false
    rec.onresult = (e: any) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) {
          gotFinal = true
          const alts: string[] = []
          for (let j = 0; j < res.length; j++) alts.push(res[j].transcript)
          h.onFinal(alts)
        } else interim += res[0].transcript
      }
      if (interim) h.onInterim(interim)
    }
    rec.onerror = (e: any) => {
      const map: Record<string, SpeechErrorKind> = {
        'no-speech': 'no-speech', 'not-allowed': 'not-allowed', 'service-not-allowed': 'service-off',
        network: 'network', 'audio-capture': 'audio-capture', aborted: 'aborted', 'language-not-supported': 'other',
      }
      // This device can't recognise the language (e.g. Punjabi): use Hindi from the next try on.
      if (e.error === 'language-not-supported') refusedLangs.add(recLang)
      gotFinal = true // suppress the no-match on end
      h.onError(map[e.error] ?? 'other')
    }
    rec.onnomatch = () => { gotFinal = true; h.onError('no-match') }
    rec.onend = () => { if (!gotFinal) h.onError('no-speech'); h.onEnd() }
    rec.start()
    return { stop: () => rec.stop(), abort: () => rec.abort() }
  },
}

// Wispr Flow (primary) lives in ./wispr.ts; Web Speech above is the fallback.

export async function micPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  try {
    const p = await navigator.permissions.query({ name: 'microphone' as PermissionName })
    return p.state
  } catch {
    return 'unknown'
  }
}

/* ------------------------------------------------------------------------
 * Text-to-speech (speechSynthesis). Punjabi replies are in Gurmukhi, Hindi in Devanagari, read by a
 * Punjabi or Hindi voice (never an English one). See pickVoice.
 * --------------------------------------------------------------------- */

let muted = false
export const setMuted = (m: boolean) => { muted = m; if (m) window.speechSynthesis?.cancel() }
export const isMuted = () => muted
export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

/**
 * Gurmukhi → Devanagari. The two scripts share the same Unicode layout (offset 0x100), so a Hindi
 * voice can read Punjabi text with Indian pronunciation when the device has no Punjabi voice
 * (most laptops). Tippi/addak/bindi are mapped by hand.
 */
export function gurmukhiToDevanagari(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const c = ch.charCodeAt(0)
    if (c === 0x0a70 || c === 0x0a02) { out += 'ं'; continue } // tippi, bindi → anusvara
    if (c === 0x0a71) { // addak: doubles the next consonant
      const next = text.charCodeAt(i + 1)
      if (next >= 0x0a15 && next <= 0x0a39) out += String.fromCharCode(next - 0x100) + '्'
      continue
    }
    if (c === 0x0a75) continue // yakash
    if (c >= 0x0a00 && c <= 0x0a6f) { out += String.fromCharCode(c - 0x100); continue }
    out += ch
  }
  return out
}

const norm = (l: string) => l.replace('_', '-').toLowerCase()
/** Best installed voice for a language ("pa-IN", or just "pa"). Natural/Google voices first: they sound far less robotic. */
const findVoice = (code: string): SpeechSynthesisVoice | undefined => {
  const voices = window.speechSynthesis.getVoices()
  const want = code.toLowerCase()
  const list = voices.filter((v) => (want.includes('-') ? norm(v.lang) === want : norm(v.lang).split('-')[0] === want))
  return list.find((v) => /google|natural|neural|premium|enhanced/i.test(v.name)) ?? list[0]
}

/** Pick the voice and the text it should read: Punjabi voice for Gurmukhi, else Hindi voice (Gurmukhi converted), English voice for English. */
function pickVoice(text: string, lang: Lang): { voice?: SpeechSynthesisVoice; text: string; lang: string } {
  const isPa = /[਀-੿]/.test(text)
  const isHi = /[ऀ-ॿ]/.test(text)
  if (isPa) {
    const pa = findVoice('pa-IN') ?? findVoice('pa')
    if (pa) return { voice: pa, text, lang: pa.lang }
    const hi = findVoice('hi-IN') ?? findVoice('hi')
    return { voice: hi, text: gurmukhiToDevanagari(text), lang: hi?.lang ?? 'hi-IN' }
  }
  if (isHi || lang === 'hi-IN') {
    const hi = findVoice('hi-IN') ?? findVoice('hi')
    return { voice: hi, text, lang: hi?.lang ?? 'hi-IN' }
  }
  const en = findVoice('en-IN') ?? findVoice('en-GB') ?? findVoice('en-US') ?? findVoice('en')
  return { voice: en, text, lang: en?.lang ?? 'en-IN' }
}

// iPhone Safari only lets a page speak after a user tap. Speak a silent utterance on the first tap
// so Kivo's later replies (which start from timers, not taps) are allowed to play.
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const unlock = () => {
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis.speak(u); window.speechSynthesis.resume() } catch { /* ignore */ }
    window.removeEventListener('pointerdown', unlock); window.removeEventListener('touchend', unlock); window.removeEventListener('keydown', unlock)
  }
  window.addEventListener('pointerdown', unlock); window.addEventListener('touchend', unlock); window.addEventListener('keydown', unlock)
}

// Chrome loads voices late; ask once early so the first sentence already gets the right voice.
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.getVoices()
  window.speechSynthesis.addEventListener?.('voiceschanged', () => window.speechSynthesis.getVoices())
}

export function speak(text: string, lang: Lang): Promise<void> {
  return new Promise((resolve) => {
    if (muted || !ttsSupported() || !text) return resolve()
    const synth = window.speechSynthesis
    synth.cancel()
    const pick = pickVoice(text, lang)
    const u = new SpeechSynthesisUtterance(pick.text)
    if (pick.voice) u.voice = pick.voice
    u.lang = pick.lang
    u.rate = 0.9
    let done = false
    const finish = () => { if (!done) { done = true; resolve() } }
    u.onend = finish
    u.onerror = finish
    setTimeout(finish, 1500 + text.length * 90) // safety net: some browsers never fire onend
    synth.speak(u)
  })
}

export const stopSpeaking = () => { if (ttsSupported()) window.speechSynthesis.cancel() }
