import { useCallback, useRef, useState, type ReactNode } from 'react'
import type { Booking, JobRequest, Lang, Provider, ReferralRequest, Trade, Village } from '../lib/types'
import { BOOKING_STATUSES } from '../lib/types'
import { TRADES, VILLAGES } from '../lib/types'
import { nextDemoPhone, uid } from '../lib/data'
import { M, TRADE_ICON, TRADE_NAME } from '../lib/i18n'
import { parseAvailability, parseRegistration, parseYesNo, type Registration } from '../lib/parser'
import { useStore } from '../lib/store'
import { useVoice } from '../lib/voice'
import { BigButton, KivoSays, MicButton, PhoneSim, TrustLine, UserSaid, VerificationBadge, YesNo } from '../components/ui'
import { answerConsent, consentCalls, pendingJobs } from '../lib/requests'
import { DEMO_UI } from '../lib/demoUI'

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

  /** Move a job along: Booked → On the way → Arrived → Done. The household's screen follows live. */
  function advanceJob(b: Booking) {
    const next = BOOKING_STATUSES[BOOKING_STATUSES.indexOf(b.status) + 1]
    if (!next) return
    store.updateBooking(b.id, { status: next })
    store.log(`${me?.name} set job ${b.id} → ${next} (Mistri tab)`)
    void say(M.jobStatusSet(L, next))
  }
  const NEXT_LABEL: Record<string, string> = { Booked: '🛵 Main chal pya / On my way', 'On the way': '🏠 Pahunch gaya / Arrived', Arrived: '✅ Kamm ho gaya / Done' }

  /* ------------------------------------------------- phone verification */
  const [otp, setOtp] = useState<{ code: string; typed: string } | null>(null)
  function startVerify() {
    const code = String(1000 + Math.floor(Math.random() * 9000))
    setOtp({ code, typed: '' })
    store.log(`Verification code sent to ${me?.phone} (Demo: ${code})`)
    void say(M.otpSent(L))
  }
  function finishVerify() {
    if (!me || !otp) return
    if (otp.typed.trim() !== otp.code) { void say(M.otpWrong(L)); return }
    store.updateProvider(me.id, { verification: 'Phone-verified', verifiedAt: new Date().toISOString() })
    store.log(`${me.name} is now Phone-verified`)
    setOtp(null)
    void say(M.otpOk(L))
  }

  /* ---------------------------------------------- incoming (from households) */

  const calls = consentCalls(store.requests)
  const jobs = pendingJobs(store.requests)
  const providerName = (id: string) => store.providers.find((p) => p.id === id)?.name ?? 'Technician'

  function answerJobRequest(r: JobRequest, accept: boolean) {
    store.putRequest({ ...r, status: accept ? 'accepted' : 'declined' })
    if (accept) { setMeId(r.providerId); setTab('profile') } // show this technician's profile and jobs
    store.log(`${providerName(r.providerId)} ${accept ? 'ACCEPTED' : 'DECLINED'} the ${r.village} job (Mistri tab)`)
    void say(accept ? `Theek hai. ${r.village} de ghar nu dass ditta.` : 'Koi gal nahi. Asi hor mistri labh lavange.')
  }

  function answerCall(r: ReferralRequest, yes: boolean) {
    const partner = store.partners.find((p) => p.id === r.partnerId)
    const res = answerConsent(r, yes, partner)
    if (res.provider) {
      store.addProvider(res.provider)
      store.log(`Provider CREATED: ${res.provider.name} · Community-referred via ${partner?.name} (consent on Mistri tab)`)
      setMeId(res.provider.id); setTab('profile')
    }
    store.putRequest(res.request)
    store.log(`${r.candidateName} answered ${yes ? 'YES' : 'NO'} to ${r.jobConsent === undefined ? 'taking the job' : 'number sharing'} (Mistri tab)`)
    if (res.request.status === 'refused') void say(M.refused(L, r.candidateName ?? ''))
    else if (res.request.status === 'joined') void say(M.added(L, r.candidateName ?? ''))
    else void say(M.q2(L))
  }

  /** One mic answers whichever call is on top: consent calls first, then job requests. */
  const onIncomingVoice = (alts: string[]) => {
    const text = alts[0]
    setHeard(text)
    const yn = parseYesNo(text)
    if (!yn) return voice.notUnderstood()
    voice.resetFailures()
    if (calls[0]) answerCall(calls[0], yn === 'yes')
    else if (jobs[0]) answerJobRequest(jobs[0], yn === 'yes')
  }

  const incoming = (calls.length > 0 || jobs.length > 0) && (
    <div className="space-y-3">
      <div className="font-extrabold text-lg">🔔 Incoming ({calls.length + jobs.length})</div>
      {calls.map((r) => {
        const partner = store.partners.find((p) => p.id === r.partnerId)
        return (
          <PhoneSim key={r.id} title={`Kivo → ${r.candidateName} (not on Kivo yet)`}>
            <div className="text-sm">🤝 {partner?.name ?? 'A local partner'} recommended you for a {TRADE_NAME[r.trade].toLowerCase()} job in 📍 {r.village}.</div>
            <div className={`text-lg font-bold ${r.jobConsent ? 'opacity-50' : ''}`}>1. {M.q1(L)} {r.jobConsent && '✅'}</div>
            {r.jobConsent && <div className="text-lg font-bold">2. {M.q2(L)}</div>}
            <YesNo onYes={() => answerCall(r, true)} onNo={() => answerCall(r, false)} />
          </PhoneSim>
        )
      })}
      {jobs.map((r) => (
        <PhoneSim key={r.id} title={`${providerName(r.providerId)}'s phone`}>
          <div className="text-lg font-bold">🔔 Nawi job – {TRADE_NAME[r.trade]}</div>
          <div>📍 {r.village} · {r.distanceKm} km · {r.problemSummary}</div>
          <div className="grid grid-cols-2 gap-2">
            <BigButton onClick={() => answerJobRequest(r, true)}>Accept</BigButton>
            <BigButton tone="white" onClick={() => answerJobRequest(r, false)}>Decline</BigButton>
          </div>
        </PhoneSim>
      ))}
      <MicButton size="md" onFinal={onIncomingVoice} label="Haan / Nahi" />
    </div>
  )

  return (
    <div className="w-full flex flex-col gap-4">
      {incoming}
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
          <label className="text-sm font-semibold opacity-70">{DEMO_UI ? 'Demo login as:' : 'Logged in as:'}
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
              <div className="-mx-5"><TrustLine p={me} /></div>
              {me.verification !== 'Phone-verified' && !otp && (
                <BigButton tone="white" className="w-full text-base" onClick={startVerify}>📞 Verify my phone</BigButton>
              )}
              {otp && (
                <div className="rounded-2xl bg-kcream p-3 space-y-2">
                  <div className="text-sm">Code sent to {me.phone}. <span className="opacity-70">(SMS not connected yet – your code: <b>{otp.code}</b>)</span></div>
                  <input inputMode="numeric" maxLength={4} value={otp.typed} onChange={(e) => setOtp({ ...otp, typed: e.target.value.replace(/\D/g, '') })}
                    className="w-full text-2xl tracking-[0.5em] text-center border-2 border-kink/15 rounded-xl px-3 py-2" placeholder="••••" aria-label="Verification code" />
                  <BigButton className="w-full" disabled={otp.typed.length !== 4} onClick={finishVerify}>Confirm</BigButton>
                </div>
              )}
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
                <div key={b.id} className={`bg-white rounded-xl px-4 py-3 border ${b.status !== 'Done' ? 'border-kgreen border-2' : 'border-kink/10'} space-y-2`}>
                  <div className="flex justify-between gap-2">
                    <span>📍 {b.village} · {b.problemSummary}</span>
                    <b className="shrink-0">{b.status}{b.rating ? ` · ⭐${b.rating}` : ''}{b.issue ? ' · ⚠' : ''}</b>
                  </div>
                  {b.status !== 'Done' && b.issue !== 'no-show' && <BigButton className="w-full text-base" onClick={() => advanceJob(b)}>{NEXT_LABEL[b.status]}</BigButton>}
                  {b.issue === 'no-show' && <div className="text-sm text-[#C62828] font-semibold">Household reported you did not come.</div>}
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
