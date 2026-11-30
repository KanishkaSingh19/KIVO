import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Booking, DebugEvent, Intent, KivoRequest, Lang, Provider, ReferralPartner, ReferralSource } from './types'
import { SEED_PARTNERS, SEED_PROVIDERS } from './data'

/** Everything lives in localStorage on this device only. Swap this module for an API client later. */
const KEY = 'kivo.v1'

export interface DebugState {
  transcript: string
  alternatives: string[]
  detectedLanguage: string
  intent: Intent | null
  corrections: string[]
  selectedProvider: string
  referralSource: ReferralSource | null
  bookingStatus: string
  events: DebugEvent[]
}

interface Persisted {
  providers: Provider[]
  partners: ReferralPartner[]
  bookings: Booking[]
  /** Shared inbox between household, technician and referral partner (see requests.ts). */
  requests: KivoRequest[]
  lang: Lang
  muted: boolean
}

const emptyDebug: DebugState = {
  transcript: '', alternatives: [], detectedLanguage: '', intent: null, corrections: [],
  selectedProvider: '', referralSource: null, bookingStatus: '', events: [],
}

const fresh = (): Persisted => ({
  providers: structuredClone(SEED_PROVIDERS), partners: structuredClone(SEED_PARTNERS), bookings: [], requests: [], lang: 'pa-IN', muted: false,
})

function load(): Persisted {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...fresh(), ...JSON.parse(raw) }
  } catch { /* ignore corrupt data */ }
  return fresh()
}

interface Store extends Persisted {
  debug: DebugState
  /** False when the phone has no network, or when "simulate no network" is on (for demos). */
  online: boolean
  simOffline: boolean
  setSimOffline: (on: boolean) => void
  /** How many saved requests were sent when the network came back (for the "back online" notice). */
  lastFlush: { count: number; at: number } | null
  setLang: (l: Lang) => void
  setMuted: (m: boolean) => void
  addProvider: (p: Provider) => void
  updateProvider: (id: string, patch: Partial<Provider>) => void
  addBooking: (b: Booking) => void
  updateBooking: (id: string, patch: Partial<Booking>) => void
  addRequest: (r: KivoRequest) => void
  /** Replace a request by id (callers pass the full updated object). */
  putRequest: (r: KivoRequest) => void
  rateProvider: (id: string, stars: number) => void
  log: (msg: string) => void
  setDebug: (patch: Partial<DebugState>) => void
  resetDemo: () => void
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Persisted>(load)
  const [debug, setDebugState] = useState<DebugState>(emptyDebug)
  const [netOnline, setNetOnline] = useState(() => navigator.onLine)
  const [simOffline, setSimOffline] = useState(() => new URLSearchParams(location.search).has('offline'))
  const [lastFlush, setLastFlush] = useState<{ count: number; at: number } | null>(null)
  const online = netOnline && !simOffline

  useEffect(() => {
    const up = () => setNetOnline(true), down = () => setNetOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])

  // Network back: send everything this phone saved while offline.
  useEffect(() => {
    if (!online) return
    setData((d) => {
      const n = d.requests.filter((r) => r.queued).length
      if (!n) return d
      setLastFlush({ count: n, at: Date.now() })
      return { ...d, requests: d.requests.map((r) => (r.queued ? { ...r, queued: false } : r)) }
    })
  }, [online])

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(data)) } catch { /* storage full or blocked */ } }, [data])

  // Cross-tab sync: when another tab (Household / Mistri / Referral) saves, load its data here.
  // This is what lets one person demo all three roles side by side.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === KEY && e.newValue) setData(load()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const log = useCallback((msg: string) => {
    const t = new Date().toLocaleTimeString()
    setDebugState((d) => ({ ...d, events: [{ t, msg }, ...d.events].slice(0, 80) }))
  }, [])
  const setDebug = useCallback((patch: Partial<DebugState>) => setDebugState((d) => ({ ...d, ...patch })), [])

  const api = useMemo<Store>(() => ({
    ...data,
    debug,
    online,
    simOffline,
    setSimOffline,
    lastFlush,
    setLang: (lang) => setData((d) => ({ ...d, lang })),
    setMuted: (muted) => setData((d) => ({ ...d, muted })),
    addProvider: (p) => setData((d) => ({ ...d, providers: [...d.providers.filter((x) => x.id !== p.id), p] })),
    updateProvider: (id, patch) => setData((d) => ({ ...d, providers: d.providers.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
    addBooking: (b) => setData((d) => ({ ...d, bookings: [b, ...d.bookings] })),
    updateBooking: (id, patch) => setData((d) => {
      const before = d.bookings.find((b) => b.id === id)
      if (!before) return d
      const after = { ...before, ...patch }
      const bump = (p: Provider, key: 'jobsDone' | 'noShows' | 'complaints') => ({ ...p, [key]: (p[key] ?? 0) + 1 })
      let providers = d.providers
      // Trust record: count each finished job and each report exactly once.
      if (after.status === 'Done' && before.status !== 'Done' && after.issue !== 'no-show') providers = providers.map((p) => (p.id === after.providerId ? bump(p, 'jobsDone') : p))
      if (after.issue && !before.issue) providers = providers.map((p) => (p.id === after.providerId ? bump(p, after.issue === 'no-show' ? 'noShows' : 'complaints') : p))
      return { ...d, providers, bookings: d.bookings.map((b) => (b.id === id ? after : b)) }
    }),
    addRequest: (r) => setData((d) => ({ ...d, requests: [{ ...r, queued: !online }, ...d.requests.filter((x) => x.id !== r.id)].slice(0, 50) })),
    putRequest: (r) => setData((d) => ({ ...d, requests: d.requests.map((x) => (x.id === r.id ? r : x)) })),
    rateProvider: (id, stars) => setData((d) => ({
      ...d,
      providers: d.providers.map((p) => p.id !== id ? p : {
        ...p, ratingCount: p.ratingCount + 1, rating: Math.round(((p.rating * p.ratingCount + stars) / (p.ratingCount + 1)) * 10) / 10,
      }),
    })),
    log,
    setDebug,
    resetDemo: () => { setData((d) => ({ ...fresh(), lang: d.lang, muted: d.muted })); setDebugState(emptyDebug) },
  }), [data, debug, log, setDebug, online, simOffline, lastFlush])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside StoreProvider')
  return s
}
