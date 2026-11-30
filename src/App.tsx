import { useEffect, useRef, useState } from 'react'
import type { Lang } from './lib/types'
import { useStore } from './lib/store'
import { useVoice } from './lib/voice'
import { setMuted as setTtsMuted } from './lib/speech'
import Household, { DEMO_UTTERANCES, type DemoCmd } from './screens/Household'
import Technician from './screens/Technician'
import Referral from './screens/Referral'
import DebugPanel from './components/DebugPanel'
import { DemoTag } from './components/ui'
import { DEMO_UI } from './lib/demoUI'
import { consentCalls, openReferrals, pendingJobs, queuedRequests } from './lib/requests'

type Mode = 'household' | 'technician' | 'referral'

export default function App() {
  const store = useStore()
  const voice = useVoice()
  const [mode, setMode] = useState<Mode>('household')
  const [demo, setDemo] = useState<DemoCmd | null>(null)
  const [demoOpen, setDemoOpen] = useState(false)
  const [householdWaiting, setHouseholdWaiting] = useState(false)
  const [debugOpen, setDebugOpen] = useState(() => location.hash === '#debug')
  const taps = useRef<number[]>([])

  useEffect(() => { setTtsMuted(store.muted) }, [store.muted])
  useEffect(() => {
    const h = () => setDebugOpen(location.hash === '#debug')
    window.addEventListener('hashchange', h)
    return () => window.removeEventListener('hashchange', h)
  }, [])

  function logoTap() {
    const now = Date.now()
    taps.current = [...taps.current.filter((t) => now - t < 2000), now]
    if (taps.current.length >= 5) { taps.current = []; setDebugOpen((o) => !o) }
  }

  function runDemo(kind: DemoCmd['kind']) {
    setMode('household')
    setDemoOpen(false)
    setDemo({ kind, nonce: Date.now() })
  }

  // Live counts from the shared inbox, so a request made on one tab is visible on the others.
  const badge: Record<Mode, number> = {
    household: householdWaiting && mode !== 'household' ? 1 : 0,
    technician: consentCalls(store.requests).length + pendingJobs(store.requests).length,
    referral: openReferrals(store.requests).length,
  }

  const tabs: { id: Mode; icon: string; label: string; sub: string }[] = [
    { id: 'household', icon: '🏠', label: 'Ghar', sub: 'Household' },
    { id: 'technician', icon: '🔧', label: 'Mistri', sub: 'Technician' },
    { id: 'referral', icon: '🏪', label: 'Referral', sub: 'Shop / Sarpanch' },
  ]

  return (
    <div className="min-h-full flex flex-col">
      <header className="bg-kgreen text-white sticky top-0 z-30 shadow">
        <div className="max-w-xl mx-auto flex items-center gap-2 px-3 py-2">
          <button onClick={logoTap} className="flex items-center gap-2 select-none" aria-label="Kivo">
            <span className="w-9 h-9 rounded-xl bg-ksaffron text-kink grid place-items-center font-extrabold text-xl">K</span>
            <span className="font-extrabold text-xl">Kivo</span>
          </button>
          <div className="flex-1" />
          <select aria-label="Language" value={store.lang} onChange={(e) => { store.setLang(e.target.value as Lang); voice.resetFailures() }}
            className="bg-kgreen-dark text-white rounded-lg px-2 py-1.5 text-base font-semibold">
            <option value="pa-IN">ਪੰਜਾਬੀ</option>
            <option value="hi-IN">हिंदी</option>
            <option value="en-IN">English</option>
          </select>
          <button onClick={() => store.setMuted(!store.muted)} className="text-2xl px-1" aria-label={store.muted ? 'Unmute' : 'Mute'}>{store.muted ? '🔇' : '🔊'}</button>
          {DEMO_UI && <button onClick={() => setDemoOpen(true)} className="bg-ksaffron text-kink font-extrabold rounded-lg px-3 py-1.5">Demo Mode</button>}
        </div>
        {demo && (
          <div className="bg-ksaffron text-kink text-center text-sm font-bold py-1">
            ▶ Demo {demo.kind} running – simulated voice, demo data
            <button className="ml-3 underline" onClick={() => setDemo(null)}>Stop</button>
          </div>
        )}
        {!store.online && (
          <div className="bg-[#3b3b3b] text-white text-center text-sm font-bold py-1.5 px-3" role="status">
            📵 No network · Buttons still work · {queuedRequests(store.requests).length > 0 ? `${queuedRequests(store.requests).length} request saved, sends when network returns` : 'Requests are saved and sent later'}
            {store.simOffline && <button className="ml-2 underline" onClick={() => store.setSimOffline(false)}>Reconnect</button>}
          </div>
        )}
        <BackOnline />
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-5">
        {/* All three stay mounted so switching tabs mid-request never loses the household's progress. */}
        <div hidden={mode !== 'household'}><Household demo={demo} onDemoEnd={() => setDemo(null)} onNeedsUser={setHouseholdWaiting} /></div>
        <div hidden={mode !== 'technician'}><Technician /></div>
        <div hidden={mode !== 'referral'}><Referral /></div>
        {DEMO_UI ? (
          <p className="text-center text-xs opacity-60 mt-8">
            <DemoTag label="Demo data" /> Providers, ETAs, calls, referral replies and availability are simulated. Phone numbers are fictional. Everything stays on this device.
          </p>
        ) : (
          /* Always visible in clean mode: the seeded technicians must never pass as real. */
          <p className="text-center text-xs opacity-60 mt-8">
            Prototype – technicians, numbers and arrival times are demo data.
          </p>
        )}
      </main>

      <nav className="sticky bottom-0 bg-white border-t-2 border-kink/10 z-30">
        <div className="max-w-xl mx-auto grid grid-cols-3">
          {tabs.map((t) => (
            <button key={t.id} onClick={() => { setDemo(null); setMode(t.id) }}
              className={`relative py-2 flex flex-col items-center ${mode === t.id ? 'text-kgreen bg-kgreen/10 font-extrabold' : 'opacity-70'}`}>
              {badge[t.id] > 0 && (
                <span className="absolute top-1 right-1/4 min-w-6 h-6 px-1 rounded-full bg-[#C62828] text-white text-sm font-extrabold grid place-items-center" aria-label={`${badge[t.id]} new`}>{badge[t.id]}</span>
              )}
              <span className="text-2xl">{t.icon}</span>
              <span className="text-base leading-tight">{t.label}</span>
              <span className="text-[11px] leading-tight opacity-70">{t.sub}</span>
            </button>
          ))}
        </div>
      </nav>

      {demoOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 grid place-items-end sm:place-items-center" onClick={() => setDemoOpen(false)}>
          <div className="bg-kcream w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-extrabold">Demo Mode</h2>
              <button className="text-2xl" onClick={() => setDemoOpen(false)}>✕</button>
            </div>
            <p className="text-sm opacity-70">Scripted, deterministic flows with simulated voice input. Demo A/B reset demo data first.</p>
            <DemoBtn tag="A" title="Sanaur motor problem" desc={`“${DEMO_UTTERANCES.A}” → Balwinder → both confirm → status → rating`} onClick={() => runDemo('A')} />
            <DemoBtn tag="B" title="Dakala electrical – nobody listed" desc={`“${DEMO_UTTERANCES.B}” → Sharma General Store → Raju consents → added → booked`} onClick={() => runDemo('B')} />
            <DemoBtn tag="C" title="Next Dakala household (after B)" desc="Raju is now found directly – no word-of-mouth needed." onClick={() => runDemo('C')} />
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button className="col-span-2 rounded-xl bg-white border-2 border-kink/15 py-2 font-semibold" onClick={() => { store.setSimOffline(!store.simOffline); setDemoOpen(false) }}>
                {store.simOffline ? '📶 Turn network back on' : '📵 Simulate no network'}
              </button>
              <button className="rounded-xl bg-white border-2 border-kink/15 py-2 font-semibold" onClick={() => { store.resetDemo(); setDemo(null); setDemoOpen(false) }}>♻ Reset demo data</button>
              <button className="rounded-xl bg-white border-2 border-kink/15 py-2 font-semibold" onClick={() => { setDebugOpen(true); setDemoOpen(false) }}>🛠 Debug panel</button>
            </div>
          </div>
        </div>
      )}

      {debugOpen && <DebugPanel onClose={() => { setDebugOpen(false); if (location.hash === '#debug') history.replaceState(null, '', location.pathname + location.search) }} />}
    </div>
  )
}

/** Brief green notice when saved requests were sent after the network came back. */
function BackOnline() {
  const { lastFlush } = useStore()
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (!lastFlush) return
    setShown(lastFlush.count)
    const t = setTimeout(() => setShown(0), 5000)
    return () => clearTimeout(t)
  }, [lastFlush])
  if (!shown) return null
  return <div className="bg-kgreen-dark text-white text-center text-sm font-bold py-1.5" role="status">📶 Back online · {shown} saved request{shown > 1 ? 's' : ''} sent</div>
}

function DemoBtn({ tag, title, desc, onClick }: { tag: string; title: string; desc: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="w-full text-left bg-white rounded-2xl border-2 border-kgreen/30 p-4 flex gap-3 items-start active:scale-[0.99]">
      <span className="w-10 h-10 shrink-0 rounded-xl bg-kgreen text-white grid place-items-center text-xl font-extrabold">{tag}</span>
      <span><span className="block text-lg font-extrabold">{title}</span><span className="block text-sm opacity-70">{desc}</span></span>
    </button>
  )
}
