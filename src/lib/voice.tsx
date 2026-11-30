import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Lang } from './types'
import { micPermission, speak, stopSpeaking, webSpeechProvider, type SpeechErrorKind, type SpeechProvider, type SpeechSession } from './speech'
import { wisprConfigured, wisprLastError, wisprLastMeta, wisprProvider } from './wispr'
import { M } from './i18n'
import { useStore } from './store'

export type FinalHandler = (alternatives: string[], lang: Lang) => void

interface Voice {
  providerName: string
  wisprStatus: 'checking' | 'active' | 'not-configured' | 'unsupported' | 'failed-fallback'
  supported: boolean
  tapOnly: boolean
  tapOnlyReason: string
  listening: boolean
  interim: string
  failCount: number
  notice: string // last spoken error/hint
  showLangSwitch: boolean
  listen: (onFinal: FinalHandler) => void
  stop: () => void
  say: (text: string) => Promise<void>
  /** Called by flows when a transcript arrived but meant nothing usable. */
  notUnderstood: () => void
  resetFailures: () => void
  forceTapOnly: (on: boolean) => void
  /** The on-screen mic that is currently in focus registers here (used by debug "simulate speech"). */
  register: (h: FinalHandler) => () => void
  inject: (text: string) => void
}

const Ctx = createContext<Voice | null>(null)

export function VoiceProvider({ children }: { children: ReactNode }) {
  const { lang, log, setDebug, online } = useStore()
  const [provider, setProvider] = useState<SpeechProvider>(webSpeechProvider)
  const [wisprStatus, setWisprStatus] = useState<Voice['wisprStatus']>('checking')
  const providerRef = useRef(provider)
  providerRef.current = provider
  const supported = wisprProvider.isSupported() || webSpeechProvider.isSupported()

  // Wispr Flow is the primary recognizer whenever the server has a WISPR_API_KEY.
  useEffect(() => {
    if (!wisprProvider.isSupported()) { setWisprStatus('unsupported'); return }
    wisprConfigured().then((ok) => {
      setWisprStatus(ok ? 'active' : 'not-configured')
      if (ok) { setProvider(wisprProvider); log('Speech provider: Wispr Flow (with Kivo dictionary context)') }
      else log('Wispr Flow not configured on server (WISPR_API_KEY) → using Web Speech fallback')
    })
  }, [log])
  const [denied, setDenied] = useState(false)
  const [serviceOff, setServiceOff] = useState(false)
  const [forced, setForced] = useState(() => new URLSearchParams(location.search).has('tapOnly'))
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [failCount, setFailCount] = useState(0)
  const [notice, setNotice] = useState('')
  const failRef = useRef(0)
  const session = useRef<SpeechSession | null>(null)
  const lastHandler = useRef<FinalHandler | null>(null)
  const langRef = useRef(lang)
  langRef.current = lang

  useEffect(() => {
    micPermission().then((s) => { if (s === 'denied') { setDenied(true); log('Mic permission denied → tap-only mode') } })
  }, [log])

  // Browser speech recognition runs on a server, so with no network Kivo switches to the tap buttons.
  const tapOnly = !supported || denied || serviceOff || forced || !online
  const tapOnlyReason = !online ? 'No network – voice needs internet, buttons work offline'
    : !supported ? 'Speech recognition not supported in this browser – try Chrome'
    : serviceOff ? 'Voice is off on this device: turn on Dictation (Settings › General › Keyboard on iPhone, System Settings › Keyboard on Mac), then reload'
    : denied ? 'Microphone permission denied – allow the mic for this site and reload'
    : forced ? 'Tap-only mode forced (test)' : ''

  const say = useCallback((text: string) => { setNotice(text); return speak(text, langRef.current) }, [])

  const listenRef = useRef<(h: FinalHandler) => void>(() => {})

  const fail = useCallback((kind: SpeechErrorKind | 'not-understood') => {
    const l = langRef.current
    if (kind === 'service-off') {
      setServiceOff(true)
      log('Speech service not allowed (Dictation off?) → tap-only mode')
      void say(M.tapOnly(l))
      return
    }
    if (kind === 'not-allowed' || kind === 'audio-capture' || kind === 'unsupported') {
      setDenied(true)
      log(`Speech error "${kind}" → tap-only mode`)
      void say(M.tapOnly(l))
      return
    }
    if (providerRef.current === wisprProvider && (kind === 'network' || kind === 'other')) {
      log(`Wispr Flow error: ${wisprLastError() || kind} → falling back to Web Speech`)
      if (webSpeechProvider.isSupported()) { setProvider(webSpeechProvider); setWisprStatus('failed-fallback') }
      void say(M.notUnderstood(l))
      return
    }
    if (kind === 'network') { log('Speech network error'); void say(M.netError(l)); return }
    if (kind === 'aborted') return
    const next = ++failRef.current
    setFailCount(next)
    log(`Not understood (${kind}), attempt ${next}`)
    if (next === 1) {
      // 1) ask to repeat, 2) retry automatically in the same language
      say(M.notUnderstood(l)).then(() => { if (lastHandler.current) listenRef.current(lastHandler.current) })
    } else if (next === 2) {
      void say(M.offerSwitch(l)) // 3) offer language switching
    } else {
      void say(M.orTap(l)) // 4) fall back to the tap controls
    }
  }, [log, say])

  const listen = useCallback((onFinal: FinalHandler) => {
    if (tapOnly) return
    stopSpeaking()
    session.current?.abort()
    lastHandler.current = onFinal
    const l = langRef.current
    setInterim('')
    setListening(true)
    const prov = providerRef.current
    log(`Listening (${l}) via ${prov.name}`)
    try {
      session.current = prov.start(l, {
        onInterim: (t) => setInterim(t),
        onFinal: (alts) => {
          setInterim(alts[0] ?? '')
          setDebug({ transcript: alts[0] ?? '', alternatives: alts })
          const meta = prov === wisprProvider ? wisprLastMeta() : null
          log(`Transcript (${prov.name}): "${alts[0]}"${alts.length > 1 ? ` (+${alts.length - 1} alternatives)` : ''}${meta ? ` · Wispr detected=${meta.detected_language || '?'} · ${meta.total_time ?? '?'} ms` : ''}`)
          if (!alts.join('').trim()) return fail('no-match')
          onFinal(alts, l)
        },
        onError: (k) => fail(k),
        onEnd: () => setListening(false),
      })
    } catch {
      setListening(false)
      fail('unsupported')
    }
  }, [tapOnly, fail, log, setDebug])
  listenRef.current = listen

  const stop = useCallback(() => { session.current?.stop(); setListening(false) }, [])

  const active = useRef<FinalHandler[]>([])
  const register = useCallback((h: FinalHandler) => {
    active.current.push(h)
    return () => { active.current = active.current.filter((x) => x !== h) }
  }, [])
  const inject = useCallback((text: string) => {
    const h = active.current[active.current.length - 1]
    setDebug({ transcript: text, alternatives: [text] })
    log(`Simulated speech (debug): "${text}"`)
    h?.([text], langRef.current)
  }, [log, setDebug])

  const v: Voice = {
    providerName: provider.name, wisprStatus,
    supported, tapOnly, tapOnlyReason, listening, interim, failCount, notice,
    showLangSwitch: failCount >= 2,
    listen, stop, say,
    notUnderstood: () => fail('not-understood'),
    resetFailures: () => { failRef.current = 0; setFailCount(0) },
    register, inject,
    forceTapOnly: (on) => { setForced(on); log(on ? 'Tap-only mode ON (forced)' : 'Tap-only mode OFF') },
  }
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}

export function useVoice(): Voice {
  const v = useContext(Ctx)
  if (!v) throw new Error('useVoice outside VoiceProvider')
  return v
}
