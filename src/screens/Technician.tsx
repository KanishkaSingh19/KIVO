import { useCallback, useRef, useState, type ReactNode } from 'react'
import type { Lang, Provider, Trade, Village } from '../lib/types'
import { TRADES, VILLAGES } from '../lib/types'
import { nextDemoPhone, uid } from '../lib/data'
import { M, TRADE_ICON, TRADE_NAME } from '../lib/i18n'
import { parseAvailability, parseRegistration, parseYesNo, type Registration } from '../lib/parser'
import { useStore } from '../lib/store'
import { useVoice } from '../lib/voice'
import { BigButton, KivoSays, MicButton, UserSaid, VerificationBadge, YesNo } from '../components/ui'

type Draft = { name: string; trade: Trade | ''; village: Village | ''; radius: number | null }

export default function Technician() {
  const store = useStore()
  const voice = useVoice()
  const L = store.lang
  const [tab, setTab] = useState<'register' | 'profile'>('profile')
  const [meId, setMeId] = useState<string>('p-gurdev')
  const [draft, setDraft] = useState<Draft>({ name: '', trade: '', village: '', radius: null })
  const [awaitingConsent, setAwaitingConsent] = useState(false)
  const [kivo, setKivo] = useState('')
  const [heard, setHeard] = useState('')
  const draftRef = useRef(draft)
  draftRef.current = draft
  const consentRef = useRef(awaitingConsent)
  consentRef.current = awaitingConsent

  const me = store.providers.find((p) => p.id === meId)
  const say = useCallback((t: string) => { setKivo(t); return voice.say(t) }, [voice])

  const complete = (d: Draft) => !!(d.name && d.trade && d.village && d.radius)

  function update(d: Draft) {
    setDraft(d)
    if (complete(d)) {
      setAwaitingConsent(true)
      void say(M.regReadback(L, d.name, d.trade as Trade, d.village as Village, d.radius as number))
    } else {
      const miss = [!d.name && 'naam / name', !d.trade && 'kamm / trade', !d.village && 'pind / village', !d.radius && 'km'].filter(Boolean).join(', ')
      void say(`${M.regPrompt(L)} (${miss})`)
    }
  }

  function save() {
    const d = draftRef.current
    if (!complete(d)) return
    const now = new Date().toISOString()
    const p: Provider = {
      id: uid('p'), name: d.name, trade: d.trade as Trade, village: d.village as Village, serviceRadiusKm: d.radius as number,
      phone: nextDemoPhone(), visitCharge: 150, availability: 'Available', rating: 0, ratingCount: 0,
      verification: 'Self-registered', consentAt: now, createdAt: now,
    }
    store.addProvider(p)
    store.log(`Technician self-registered: ${p.name} · ${p.trade} · ${p.village} · ${p.serviceRadiusKm} km (consent ${now})`)
    setAwaitingConsent(false)
    setDraft({ name: '', trade: '', village: '', radius: null })
    setMeId(p.id)
    setTab('profile')
    void say(M.regSaved(L, p.name))
  }

  const onRegVoice = (alts: string[], _l: Lang) => {
    const text = alts[0]
    setHeard(text)
    if (consentRef.current) {
      const yn = parseYesNo(text)
      if (yn === 'yes') return save()
      if (yn === 'no') { setAwaitingConsent(false); store.log('Registration NOT saved (technician said no)'); return void say(M.regPrompt(L)) }
    }
    const r: Registration = parseRegistration(text)
    store.setDebug({ transcript: text, intent: null })
    store.log(`Registration parse: ${JSON.stringify(r)}`)
    const d = draftRef.current
    const next: Draft = { name: r.name || d.name, trade: r.trade || d.trade, village: r.village || d.village, radius: r.serviceRadiusKm ?? d.radius }
    if ((!r.name && !r.trade && !r.village && !r.serviceRadiusKm)) return voice.notUnderstood()
    voice.resetFailures()
    setAwaitingConsent(false)
    update(next)
  }

  const onAvailVoice = (alts: string[]) => {
    const text = alts[0]
    setHeard(text)
    const a = parseAvailability(text)
    if (!a || !me) return voice.notUnderstood()
    voice.resetFailures()
    store.updateProvider(me.id, { availability: a })
    store.log(`${me.name} availability → ${a} (voice: "${text}")`)
    void say(M.availSet(L, a))
  }

  const setAvail = (a: 'Available' | 'Busy') => {
    if (!me) return
    store.updateProvider(me.id, { availability: a })
    store.log(`${me.name} availability → ${a} (tap)`)
    void say(M.availSet(L, a))
  }

  const myJobs = store.bookings.filter((b) => b.providerId === meId)

  return (
    <div className="w-full flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2">
        <BigButton tone={tab === 'profile' ? 'green' : 'white'} onClick={() => setTab('profile')}>👤 Mera profile</BigButton>
        <BigButton tone={tab === 'register' ? 'green' : 'white'} onClick={() => { setTab('register'); void say(M.regPrompt(L)) }}>📝 Register</BigButton>
      </div>

      {heard && <UserSaid text={heard} />}
      {kivo && <KivoSays>{kivo}</KivoSays>}

      {tab === 'register' && (
        <>
          <div className="text-center text-sm opacity-70">e.g. “Mera naam Harpreet, plumber, Ghanaur, 15 kilometer.”</div>
          <MicButton onFinal={onRegVoice} label={awaitingConsent ? 'Haan / Nahi' : M.regPrompt(L)} />
          <div className="bg-white rounded-2xl p-4 border border-kink/10 space-y-3">
            <Field label="Naam / Name">
              <input value={draft.name} onChange={(e) => { setAwaitingConsent(false); setDraft({ ...draft, name: e.target.value }) }}
                className="w-full text-xl border-2 border-kink/15 rounded-xl px-3 py-2" placeholder="Harpreet" />
            </Field>
            <Field label="Kamm / Trade">
              <div className="grid grid-cols-2 gap-2">
                {TRADES.map((t) => <Chip key={t} on={draft.trade === t} onClick={() => update({ ...draft, trade: t })}>{TRADE_ICON[t]} {TRADE_NAME[t]}</Chip>)}
              </div>
            </Field>
            <Field label="Pind / Village">
              <div className="grid grid-cols-3 gap-2">
                {VILLAGES.map((v) => <Chip key={v} on={draft.village === v} onClick={() => update({ ...draft, village: v })}>{v}</Chip>)}
              </div>
            </Field>
            <Field label="Service radius">
              <div className="grid grid-cols-4 gap-2">
                {[5, 10, 15, 25].map((k) => <Chip key={k} on={draft.radius === k} onClick={() => update({ ...draft, radius: k })}>{k} km</Chip>)}
              </div>
            </Field>
          </div>
          {awaitingConsent && (
            <div className="space-y-2">
              <div className="text-center font-semibold">Save only with your consent:</div>
              <YesNo onYes={save} onNo={() => { setAwaitingConsent(false); store.log('Registration NOT saved (technician said no)') }} />
            </div>
          )}
          {!awaitingConsent && complete(draft) && <BigButton onClick={() => update(draft)}>Check & confirm</BigButton>}
        </>
      )}

      {tab === 'profile' && (
        <>
          <label className="text-sm font-semibold opacity-70">Demo login as:
            <select value={meId} onChange={(e) => setMeId(e.target.value)} className="ml-2 text-lg border-2 border-kink/15 rounded-lg px-2 py-1 bg-white">
              {store.providers.map((p) => <option key={p.id} value={p.id}>{p.name} – {TRADE_NAME[p.trade]}</option>)}
            </select>
          </label>
          {me && (
            <div className="bg-white rounded-3xl border-2 border-kgreen/30 p-5 space-y-2">
              <div className="text-2xl font-extrabold">{TRADE_ICON[me.trade]} {me.name}</div>
              <div className="text-lg">{TRADE_NAME[me.trade]} · {me.village} · {me.serviceRadiusKm} km</div>
              <VerificationBadge v={me.verification} />
              {me.referralSource && <div className="text-sm">🤝 via {me.referralSource.partnerName} · consent {new Date(me.consentAt ?? '').toLocaleString()}</div>}
              <div className={`mt-3 text-center text-3xl font-extrabold rounded-2xl py-4 ${me.availability === 'Available' ? 'bg-kgreen text-white' : 'bg-[#e9e6dc]'}`}>
                {me.availability === 'Available' ? '🟢 Available' : '⏸ Busy'}
              </div>
            </div>
          )}
          <MicButton onFinal={onAvailVoice} label={M.availPrompt(L)} />
          <div className="grid grid-cols-2 gap-3">
            <BigButton onClick={() => setAvail('Available')}>🟢 Hun free haan</BigButton>
            <BigButton tone="white" onClick={() => setAvail('Busy')}>⏸ Aaj busy haan</BigButton>
          </div>
          {myJobs.length > 0 && (
            <div className="space-y-2">
              <div className="font-bold">Mere kamm / My jobs</div>
              {myJobs.map((b) => (
                <div key={b.id} className="bg-white rounded-xl px-4 py-2 border border-kink/10 flex justify-between">
                  <span>📍 {b.village} · {b.problemSummary}</span><b>{b.status}{b.rating ? ` · ⭐${b.rating}` : ''}</b>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div><div className="text-sm font-bold opacity-70 mb-1">{label}</div>{children}</div>
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return <button onClick={onClick} className={`rounded-xl px-2 py-2 text-base font-semibold border-2 ${on ? 'bg-kgreen text-white border-kgreen' : 'bg-white border-kink/15'}`}>{children}</button>
}
