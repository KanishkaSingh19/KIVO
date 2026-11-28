import type { Lang } from './types'
import { contextualVocabulary } from './vocab'

/* ------------------------------------------------------------------------
 * Speech-to-text. Pluggable: the app talks to the `SpeechProvider` interface
 * so a Wispr Flow (or server-side) recognizer can replace Web Speech later.
 * --------------------------------------------------------------------- */

export type SpeechErrorKind = 'no-speech' | 'no-match' | 'not-allowed' | 'unsupported' | 'network' | 'audio-capture' | 'aborted' | 'other'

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
    rec.lang = lang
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
        'no-speech': 'no-speech', 'not-allowed': 'not-allowed', 'service-not-allowed': 'not-allowed',
        network: 'network', 'audio-capture': 'audio-capture', aborted: 'aborted', 'language-not-supported': 'other',
      }
      gotFinal = true // suppress the no-match on end
      h.onError(map[e.error] ?? 'other')
    }
    rec.onnomatch = () => { gotFinal = true; h.onError('no-match') }
    rec.onend = () => { if (!gotFinal) h.onError('no-speech'); h.onEnd() }
    rec.start()
    return { stop: () => rec.stop(), abort: () => rec.abort() }
  },
}

/**
 * Wispr Flow adapter placeholder. Kivo passes `contextualVocabulary()` (villages,
 * trades, common Punjabi/Hindi/English repair words) as context. Not wired to a
 * live endpoint in this prototype — set VITE_WISPR_FLOW_ENDPOINT to enable once
 * the documented API/credentials are available.
 */
export const wisprFlowConfig = {
  endpoint: (import.meta.env.VITE_WISPR_FLOW_ENDPOINT as string | undefined) ?? '',
  vocabulary: contextualVocabulary(),
  get enabled() { return !!this.endpoint },
}

export const speechProvider: SpeechProvider = webSpeechProvider

export async function micPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  try {
    const p = await navigator.permissions.query({ name: 'microphone' as PermissionName })
    return p.state
  } catch {
    return 'unknown'
  }
}

/* ------------------------------------------------------------------------
 * Text-to-speech (speechSynthesis). Prompts are romanized, so an Indian-English
 * voice usually pronounces them best; native-script text uses a pa/hi voice.
 * --------------------------------------------------------------------- */

let muted = false
export const setMuted = (m: boolean) => { muted = m; if (m) window.speechSynthesis?.cancel() }
export const isMuted = () => muted
export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

function pickVoice(text: string, lang: Lang): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices()
  const native = /[਀-੿]/.test(text) ? 'pa' : /[ऀ-ॿ]/.test(text) ? 'hi' : null
  const order = native ? [`${native}-IN`, 'hi-IN', 'en-IN'] : lang === 'en-IN' ? ['en-IN', 'en-GB', 'en-US'] : ['en-IN', 'hi-IN', 'en-GB']
  for (const l of order) {
    const v = voices.find((x) => x.lang.replace('_', '-').toLowerCase() === l.toLowerCase())
    if (v) return v
  }
  return voices.find((v) => v.lang.startsWith('en'))
}

export function speak(text: string, lang: Lang): Promise<void> {
  return new Promise((resolve) => {
    if (muted || !ttsSupported() || !text) return resolve()
    const synth = window.speechSynthesis
    synth.cancel()
    const u = new SpeechSynthesisUtterance(text)
    const v = pickVoice(text, lang)
    if (v) { u.voice = v; u.lang = v.lang } else u.lang = lang
    u.rate = 0.92
    let done = false
    const finish = () => { if (!done) { done = true; resolve() } }
    u.onend = finish
    u.onerror = finish
    setTimeout(finish, 1500 + text.length * 90) // safety net: some browsers never fire onend
    synth.speak(u)
  })
}

export const stopSpeaking = () => { if (ttsSupported()) window.speechSynthesis.cancel() }
