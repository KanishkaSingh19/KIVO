import { useMemo, useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import { useVoice } from '../lib/voice'
import { parseAvailability, parseRequest } from '../lib/parser'
import { searchProviders, SEED_PROVIDERS } from '../lib/data'
import { contextualVocabulary } from '../lib/vocab'
import { wisprLastError, wisprLastMeta } from '../lib/wispr'

/** Developer panel (open with #debug or 5 taps on the logo). */
export default function DebugPanel({ onClose }: { onClose: () => void }) {
  const { debug, providers, bookings } = useStore()
  const voice = useVoice()
  const [text, setText] = useState('')
  const checks = useMemo(selfCheck, [])

  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full sm:w-[460px] bg-[#101a14] text-[#d7f5df] font-mono text-xs overflow-y-auto shadow-2xl">
      <div className="sticky top-0 bg-[#101a14] flex justify-between items-center px-4 py-3 border-b border-white/10">
        <b className="text-sm">🛠 Kivo debug – voice → structured action</b>
        <button onClick={onClose} className="text-lg px-2">✕</button>
      </div>
      <div className="p-4 space-y-4">
        <Sec title="Simulate speech (routes to the mic in focus)">
          <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) voice.inject(text.trim()) }} className="flex gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} className="flex-1 bg-black/40 rounded px-2 py-1.5 text-[#d7f5df]" placeholder="Sanor vich motar kharab hai" />
            <button className="bg-[#1B7F3B] text-white rounded px-3">Send</button>
          </form>
          <div className="flex flex-wrap gap-1 mt-2">
            {['Saadi motor band ho gayi, paani nahi aa reha, Sanaur vich mechanic chahida.', 'Light baar baar ja rahi hai, wiring kharab hai, Dakala se.', 'Sanor vich motar kharab hai.', 'Current lag gaya.', 'Hun free haan.', 'Haan', 'Nahi', 'Chaar'].map((s) => (
              <button key={s} onClick={() => voice.inject(s)} className="bg-white/10 rounded px-1.5 py-0.5 text-left">{s.length > 28 ? s.slice(0, 28) + '…' : s}</button>
            ))}
          </div>
        </Sec>
        <Sec title="Speech layer">
          <Row k="recognizer" v={`${voice.providerName} · supported=${voice.supported}`} />
          <Row k="tap-only" v={voice.tapOnly ? `YES (${voice.tapOnlyReason})` : 'no'} />
          <Row k="fail count" v={String(voice.failCount)} />
          <Row k="Wispr Flow" v={`${voice.wisprStatus} · dictionary_context: ${contextualVocabulary().length} terms`} />
          {wisprLastMeta().detected_language && <Row k="Wispr last" v={`detected=${wisprLastMeta().detected_language} · ${wisprLastMeta().total_time ?? '?'} ms`} />}
          {wisprLastError() && <Row k="Wispr error" v={wisprLastError()} />}
          <label className="flex items-center gap-2 mt-1"><input type="checkbox" checked={voice.tapOnly && voice.tapOnlyReason.startsWith('Tap-only mode forced')} onChange={(e) => voice.forceTapOnly(e.target.checked)} /> Force tap-only (TEST 6)</label>
        </Sec>
        <Sec title="Latest transcript">
          <Row k="transcript" v={debug.transcript || '—'} />
          {debug.alternatives.length > 1 && <Row k="alternatives" v={debug.alternatives.slice(1).join(' | ')} />}
          <Row k="language" v={debug.detectedLanguage || '—'} />
          <Row k="confidence" v={debug.intent ? String(debug.intent.confidence) : '—'} />
          <Row k="corrections" v={debug.corrections.join(', ') || '—'} />
        </Sec>
        <Sec title="Extracted intent JSON">
          <pre className="bg-black/40 rounded p-2 whitespace-pre-wrap">{debug.intent ? JSON.stringify(debug.intent, null, 2) : '—'}</pre>
        </Sec>
        <Sec title="Action state">
          <Row k="selected provider" v={debug.selectedProvider || '—'} />
          <Row k="referral source" v={debug.referralSource ? `${debug.referralSource.partnerName} (${debug.referralSource.partnerVillage}): “${debug.referralSource.note}”` : '—'} />
          <Row k="booking status" v={debug.bookingStatus || '—'} />
          <Row k="providers" v={`${providers.length} (${providers.filter((p) => p.verification === 'Community-referred').length} community-referred)`} />
          <Row k="bookings" v={String(bookings.length)} />
        </Sec>
        <Sec title="Parser self-check (acceptance)">
          {checks.map((c) => <div key={c.name}>{c.ok ? '✅' : '❌'} {c.name}</div>)}
        </Sec>
        <Sec title="Simulated events">
          {debug.events.length === 0 && <div className="opacity-50">none yet</div>}
          {debug.events.map((e, i) => <div key={i} className="border-b border-white/5 py-0.5"><span className="opacity-50">{e.t}</span> {e.msg}</div>)}
        </Sec>
      </div>
    </aside>
  )
}

function Sec({ title, children }: { title: string; children: ReactNode }) {
  return <section><div className="text-[#F4A300] font-bold mb-1 uppercase tracking-wide">{title}</div>{children}</section>
}
function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex gap-2"><span className="opacity-50 w-28 shrink-0">{k}</span><span className="break-words min-w-0">{v}</span></div>
}

function selfCheck() {
  const t1 = parseRequest('Saadi motor band ho gayi, paani nahi aa reha, Sanaur vich mechanic chahida.').intent
  const t2 = parseRequest('Light baar baar ja rahi hai, wiring kharab hai, Dakala se.').intent
  const t3 = parseRequest('Sanor vich motar kharab hai.').intent
  return [
    { name: 'T1 motor/Sanaur → Balwinder', ok: t1.service === 'pump_mechanic' && t1.village === 'Sanaur' && searchProviders(SEED_PROVIDERS, 'pump_mechanic', 'Sanaur')[0]?.provider.id === 'p-balwinder' },
    { name: 'T2 Dakala electrician → none listed', ok: t2.service === 'electrician' && t2.village === 'Dakala' && searchProviders(SEED_PROVIDERS, 'electrician', 'Dakala').length === 0 },
    { name: 'T3 Sanor/motar → Sanaur/pump', ok: t3.service === 'pump_mechanic' && t3.village === 'Sanaur' },
    { name: 'T4 "Current lag gaya" → safety', ok: parseRequest('Current lag gaya.').intent.is_safety_risk },
    { name: 'T5 "Hun free haan" → Available', ok: parseAvailability('Hun free haan.') === 'Available' },
  ]
}
