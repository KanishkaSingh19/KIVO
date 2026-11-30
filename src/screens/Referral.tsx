import { useCallback, useRef, useState } from 'react'
import type { Lang, Provider, ReferralRequest, Trade } from '../lib/types'
import { TRADES } from '../lib/types'
import { distanceKm, nextDemoPhone, uid } from '../lib/data'
import { isReferral, openReferrals, recommend } from '../lib/requests'
import { DEMO_UI } from '../lib/demoUI'
import { M, TRADE_ICON, TRADE_NAME } from '../lib/i18n'
import { parseReferral, parseYesNo, type ReferralCandidate } from '../lib/parser'
import { useStore } from '../lib/store'
import { useVoice } from '../lib/voice'
import { BigButton, KivoSays, MicButton, PhoneSim, UserSaid, VerificationBadge, YesNo } from '../components/ui'

type Phase = 'ask' | 'q1' | 'q2' | 'added' | 'refused' | 'sent'

/** Shopkeeper / sarpanch mode: recommend technicians who are not on Kivo yet. */
export default function Referral() {
  const store = useStore()
  const voice = useVoice()
  const L = store.lang
  const [partnerId, setPartnerId] = useState('rp-sharma')
  const [trade, setTrade] = useState<Trade>('electrician')
  const [cand, setCand] = useState<(ReferralCandidate & { quote: string }) | null>(null)
  const [phase, setPhase] = useState<Phase>('ask')
  const [kivo, setKivo] = useState('')
  const [heard, setHeard] = useState<{ who: string; text: string } | null>(null)
  /** A household request this partner is answering (from the inbox). */
  const [activeId, setActiveId] = useState<string | null>(null)
  const [typedName, setTypedName] = useState('')
  const [typedPlace, setTypedPlace] = useState('')
  const st = useRef({ phase, cand, activeId })
  st.current = { phase, cand, activeId }

  const partner = store.partners.find((p) => p.id === partnerId)!
  const say = useCallback((t: string) => { setKivo(t); return voice.say(t) }, [voice])

  function reset() { setCand(null); setPhase('ask'); setHeard(null); setKivo(''); setActiveId(null); setTypedName(''); setTypedPlace('') }

  const inbox = openReferrals(store.requests)
    .filter((r) => r.village === partner.village || distanceKm(r.village, partner.village) <= 20)
  const active = store.requests.find((r): r is ReferralRequest => isReferral(r) && r.id === activeId)

  function openRequest(r: ReferralRequest) {
    reset()
    setActiveId(r.id)
    setTrade(r.trade)
    void say(M.refAsk(L, r.trade, r.village))
  }

  /** Answer a household request: save the recommendation; Kivo then calls the technician (Mistri tab). */
  function sendRecommendation(name: string, landmark: string, quote: string) {
    const r = store.requests.find((x): x is ReferralRequest => isReferral(x) && x.id === st.current.activeId)
    if (!r || r.status !== 'open') { store.log('That request was already answered or closed'); reset(); return }
    store.putRequest(recommend(r, partner, name, landmark, quote))
    store.log(`${partner.name} recommended ${name} for the ${r.village} household — NOT added yet; consent call goes to the Mistri tab`)
    setPhase('sent')
    void say(M.callingTech(L, name))
  }

  function onTyped() {
    const name = typedName.trim()
    if (!name) return
    const place = typedPlace.trim()
    const quote = `${name} ${TRADE_NAME[trade].toLowerCase()}${place ? ', ' + place : ''}.`
    setHeard({ who: partner.name, text: quote })
    if (st.current.activeId) return sendRecommendation(name, place, quote)
    startConsent({ name, trade, landmark: place, village: partner.village, quote })
  }

  function startConsent(full: ReferralCandidate & { quote: string }) {
    const existing = store.providers.find((p) => p.name.toLowerCase() === full.name.toLowerCase() && p.trade === full.trade && p.village === full.village)
    if (existing) { store.log(`${full.name} is already on Kivo — no duplicate created`); return void say(M.alreadyListed(L, full.name)) }
    setCand(full)
    store.setDebug({ referralSource: { partnerId: partner.id, partnerName: partner.name, partnerVillage: partner.village, note: full.quote } })
    store.log(`${partner.name} recommended ${full.name} (${full.trade}) — NOT added yet; starting consent call (Demo)`)
    setPhase('q1')
    void say(`${M.callingTech(L, full.name)} ${M.q1(L)}`)
  }

  function onPartnerVoice(alts: string[], _l: Lang) {
    const text = alts[0]
    setHeard({ who: partner.name, text })
    const c = parseReferral(text)
    store.log(`Referral parse: ${JSON.stringify(c)}`)
    if (!c.name) return voice.notUnderstood()
    voice.resetFailures()
    store.setDebug({ transcript: text })
    if (st.current.activeId) return sendRecommendation(c.name, c.landmark, text)
    startConsent({ ...c, trade: c.trade || trade, village: c.village || partner.village, quote: text })
  }

  function techAnswer(yes: boolean) {
    const { phase: ph, cand: c } = st.current
    if (!c) return
    store.log(`${c.name} answered ${yes ? 'YES' : 'NO'} to ${ph === 'q1' ? 'taking jobs' : 'number sharing'}`)
    if (!yes) { setPhase('refused'); store.log(`${c.name} NOT added to the network`); return void say(M.refused(L, c.name)) }
    if (ph === 'q1') { setPhase('q2'); return void say(M.q2(L)) }
    const now = new Date().toISOString()
    const p: Provider = {
      id: uid('p'), name: c.name, trade: (c.trade || trade) as Trade, village: c.village || partner.village, serviceRadiusKm: 10,
      phone: nextDemoPhone(), visitCharge: 150, availability: 'Available', rating: 0, ratingCount: 0, verification: 'Community-referred',
      referralSource: { partnerId: partner.id, partnerName: partner.name, partnerVillage: partner.village, note: c.quote },
      consentAt: now, landmark: c.landmark, createdAt: now,
    }
    store.addProvider(p)
    store.log(`Provider CREATED: ${p.name} · Community-referred via ${partner.name} · consent ${now}`)
    setPhase('added')
    void say(M.added(L, c.name))
  }

  function onTechVoice(alts: string[]) {
    const c = st.current.cand
    setHeard({ who: c?.name ?? '', text: alts[0] })
    const yn = parseYesNo(alts[0])
    if (!yn) return voice.notUnderstood()
    voice.resetFailures()
    techAnswer(yn === 'yes')
  }

  const myReferrals = store.providers.filter((p) => p.referralSource?.partnerId === partner.id)

  return (
    <div className="w-full flex flex-col gap-4">
      <label className="text-sm font-semibold opacity-70">{DEMO_UI ? 'Demo login as:' : 'Logged in as:'}
        <select value={partnerId} onChange={(e) => { setPartnerId(e.target.value); reset() }} className="ml-2 text-lg border-2 border-kink/15 rounded-lg px-2 py-1 bg-white">
          {store.partners.map((p) => <option key={p.id} value={p.id}>{p.name} – {p.village}</option>)}
        </select>
      </label>

      {phase === 'ask' && !activeId && inbox.length > 0 && (
        <div className="space-y-2">
          <div className="font-extrabold text-lg">📥 Households need help ({inbox.length})</div>
          {inbox.map((r) => (
            <button key={r.id} onClick={() => openRequest(r)}
              className="w-full text-left bg-white rounded-2xl border-2 border-ksaffron p-4 flex items-center gap-3 active:scale-[0.99]">
              <span className="text-4xl">{TRADE_ICON[r.trade]}</span>
              <span className="flex-1">
                <span className="block text-xl font-extrabold">{TRADE_NAME[r.trade]} · 📍 {r.village}</span>
                <span className="block text-sm opacity-70">{r.problemSummary || 'Needs help'} · {new Date(r.createdAt).toLocaleTimeString()}</span>
              </span>
              <span className="rounded-xl bg-kgreen text-white font-bold px-3 py-2">Answer</span>
            </button>
          ))}
        </div>
      )}

      {phase === 'ask' && (
        <>
          <div className="rounded-3xl bg-white border-2 border-ksaffron p-5 text-center">
            <div className="text-4xl">{TRADE_ICON[trade]}</div>
            <div className="text-2xl font-extrabold">{M.refAsk(L, trade, active?.village ?? partner.village)}</div>
            <div className="text-base opacity-70">Do you know a{trade === 'electrician' ? 'n' : ''} {TRADE_NAME[trade].toLowerCase()} near {active?.village ?? partner.village}?</div>
            {active && <div className="text-sm mt-1">🏠 A household in {active.village} is waiting · {active.problemSummary}</div>}
          </div>
          {!activeId && (
            <div className="grid grid-cols-4 gap-2">
              {TRADES.map((t) => (
                <button key={t} onClick={() => setTrade(t)} className={`rounded-xl py-2 text-2xl border-2 ${t === trade ? 'bg-kgreen border-kgreen' : 'bg-white border-kink/15'}`} aria-label={TRADE_NAME[t]}>{TRADE_ICON[t]}</button>
              ))}
            </div>
          )}
          {heard && <UserSaid text={`${heard.who}: ${heard.text}`} />}
          {kivo && <KivoSays>{kivo}</KivoSays>}
          <MicButton onFinal={onPartnerVoice} label="e.g. “Raju electrician, bus stand de kol.”" />
          <div className="bg-white rounded-2xl p-3 border border-kink/10 space-y-2">
            <div className="text-sm font-bold opacity-70">Or type it</div>
            <input value={typedName} onChange={(e) => setTypedName(e.target.value)} placeholder="ਨਾਮ / Name (Raju)"
              className="w-full text-lg border-2 border-kink/15 rounded-xl px-3 py-2" />
            <input value={typedPlace} onChange={(e) => setTypedPlace(e.target.value)} placeholder="ਕਿੱਥੇ / Where (bus stand de kol)"
              className="w-full text-lg border-2 border-kink/15 rounded-xl px-3 py-2" />
            <BigButton className="w-full" disabled={!typedName.trim()} onClick={onTyped}>Send recommendation</BigButton>
          </div>
          {activeId && <button className="w-full text-base underline opacity-60" onClick={reset}>← Back to requests</button>}
        </>
      )}

      {phase === 'sent' && active && (
        <div className="bg-white rounded-2xl p-4 border-2 border-ksaffron space-y-2">
          <div className="text-sm font-bold opacity-70">🏪 {partner.name} recommended</div>
          <div className="text-2xl font-extrabold">{active.candidateName} · {TRADE_NAME[active.trade]}</div>
          {active.landmark && <div className="text-lg">📍 {active.landmark}</div>}
          {active.status === 'recommended' && <div className="text-lg">📞 Kivo is calling {active.candidateName} for consent{DEMO_UI && <> (<b>Mistri</b> tab)</>}… Job {active.jobConsent ? '✅' : '⏳'} · Number {active.shareConsent ? '✅' : '⏳'}</div>}
          {active.status === 'joined' && <div className="text-xl font-extrabold text-kgreen">🤝 {active.candidateName} said yes and joined Kivo. The {active.village} household is being connected.</div>}
          {active.status === 'refused' && <div className="text-lg font-semibold">🚫 {M.refused(L, active.candidateName ?? '')}</div>}
          {active.status === 'cancelled' && <div className="text-lg opacity-70">The household closed this request.</div>}
          <div className="text-sm">🔒 Not added and no number shown until {active.candidateName} says yes to both questions.</div>
          {active.status !== 'recommended' && <BigButton className="w-full" onClick={reset}>➕ ਹੋਰ ਦੱਸੋ / Recommend another</BigButton>}
        </div>
      )}

      {phase !== 'ask' && cand && (
        <>
          <div className="bg-white rounded-2xl p-4 border-2 border-ksaffron">
            <div className="text-sm font-bold opacity-70">🏪 {partner.name} recommends</div>
            <div className="text-2xl font-extrabold">{cand.name} · {TRADE_NAME[(cand.trade || trade) as Trade]}</div>
            {cand.landmark && <div className="text-lg">📍 {cand.landmark}, {cand.village || partner.village}</div>}
            <div className="text-sm mt-1">🔒 Not added and no number shown until {cand.name} says yes to both questions.</div>
          </div>
          {heard && <UserSaid text={`${heard.who}: ${heard.text}`} />}
          {kivo && <KivoSays>{kivo}</KivoSays>}
        </>
      )}

      {(phase === 'q1' || phase === 'q2') && cand && (
        <PhoneSim title={`Kivo → ${cand.name}`}>
          <div className={`text-lg font-bold ${phase === 'q2' ? 'opacity-50' : ''}`}>1. {M.q1(L)} {phase === 'q2' && '✅'}</div>
          {phase === 'q2' && <div className="text-lg font-bold">2. {M.q2(L)}</div>}
          <YesNo onYes={() => techAnswer(true)} onNo={() => techAnswer(false)} />
          <MicButton size="md" onFinal={onTechVoice} label={`${cand.name} – Haan / Nahi`} />
        </PhoneSim>
      )}

      {phase === 'added' && (
        <div className="bg-kgreen/10 border-2 border-kgreen rounded-2xl p-4">
          <div className="text-2xl font-extrabold text-kgreen">🤝 {cand?.name} joined Kivo</div>
          <div>Households near {partner.village} can now find them directly.</div>
        </div>
      )}
      {phase === 'refused' && <div className="bg-[#fdecea] rounded-2xl p-4 text-lg font-semibold">🚫 {M.refused(L, cand?.name ?? '')}</div>}
      {(phase === 'added' || phase === 'refused') && <BigButton onClick={reset}>➕ ਹੋਰ ਦੱਸੋ / Recommend another</BigButton>}

      {myReferrals.length > 0 && (
        <div className="space-y-2">
          <div className="font-bold">ਤੁਹਾਡੀਆਂ ਸਿਫ਼ਾਰਸ਼ਾਂ / Your referrals</div>
          {myReferrals.map((p) => (
            <div key={p.id} className="bg-white rounded-xl px-4 py-2 border border-kink/10 flex justify-between items-center">
              <span>{TRADE_ICON[p.trade]} {p.name} · {p.village}</span><VerificationBadge v={p.verification} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
