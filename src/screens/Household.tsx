import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import type { Booking, JobRequest, Lang, Provider, ReferralRequest, Trade, Village } from '../lib/types'
import { BOOKING_STATUSES, VILLAGES } from '../lib/types'
import { busyNearby, distanceKm, etaMinutes, searchProviders, simulateReferral, uid } from '../lib/data'
import { answerConsent, isJob, isReferral, recommend, toReferral } from '../lib/requests'
import { DEMO_UI } from '../lib/demoUI'
import { initialFlow, reducer, type FlowState } from '../lib/householdFlow'
import { M, TRADE_ICON, TRADE_NAME } from '../lib/i18n'
import { isSafetyRisk, parseRating, parseRequest, parseYesNo } from '../lib/parser'
import { useStore } from '../lib/store'
import { useVoice } from '../lib/voice'
import { BigButton, DemoTag, KivoSays, MicButton, PhoneSim, ProviderCard, Spinner, Stars, UserSaid, VerificationBadge, YesNo } from '../components/ui'

export interface DemoCmd { kind: 'A' | 'B' | 'C'; nonce: number }

export const DEMO_UTTERANCES = {
  A: 'Saadi motor band ho gayi, paani nahi aa reha, Sanaur vich mechanic chahida.',
  B: 'Light baar baar ja rahi hai, wiring kharab hai, Dakala se.',
  C: 'Dakala vich bijli di wiring kharab hai, electrician chahida.',
}

const FALLBACK_BUTTONS: { trade: Trade; label: string; sub: string }[] = [
  { trade: 'plumber', label: 'Water', sub: 'ਪਾਣੀ · पानी' },
  { trade: 'electrician', label: 'Electricity', sub: 'ਬਿਜਲੀ · बिजली' },
  { trade: 'pump_mechanic', label: 'Motor / Pump', sub: 'ਮੋਟਰ · मोटर' },
  { trade: 'vehicle_mechanic', label: 'Vehicle', sub: 'ਟਰੈਕਟਰ · गाड़ी' },
]

type Line = { text: string; who?: string; demo?: boolean }

export default function Household({ demo, onDemoEnd, onNeedsUser }: { demo: DemoCmd | null; onDemoEnd: () => void; onNeedsUser?: (yes: boolean) => void }) {
  const store = useStore()
  const voice = useVoice()
  const [s, dispatch] = useReducer(reducer, store.lang, initialFlow)
  const sRef = useRef<FlowState>(s)
  sRef.current = s
  const storeRef = useRef(store)
  storeRef.current = store
  const [kivoLine, setKivoLine] = useState('')
  const [userLine, setUserLine] = useState<Line | null>(null)
  const [simInterim, setSimInterim] = useState<string | undefined>()
  const speechRef = useRef<Promise<void>>(Promise.resolve())
  const techAcceptedAt = useRef('')
  const demoFast = useRef(false)
  // Shared requests this household is waiting on (answered from the Mistri / Referral tabs).
  const flowNonce = useRef(0)
  const jobReq = useRef<{ key: string; id: string } | null>(null)
  const refReq = useRef<{ key: string; id: string } | null>(null)

  const L: Lang = s.transcript ? s.reqLang : store.lang
  const provider = store.providers.find((p) => p.id === s.providerId)
  const booking = store.bookings.find((b) => b.id === s.bookingId)
  const myJobReq = store.requests.find((r): r is JobRequest => isJob(r) && r.id === jobReq.current?.id)
  const myRefReq = store.requests.find((r): r is ReferralRequest => isReferral(r) && r.id === refReq.current?.id)
  const { log, setDebug } = store

  const say = useCallback((text: string) => {
    setKivoLine(text)
    speechRef.current = voice.say(text)
    return speechRef.current
  }, [voice])

  /* --------------------------------------------------------- step effects */

  useEffect(() => {
    const st = sRef.current
    const lang: Lang = st.transcript ? st.reqLang : storeRef.current.lang
    switch (st.step) {
      case 'home':
        if (st.retry) void say(M.retryRequest(lang)); else setKivoLine('')
        break
      case 'safety':
        log('⚠️ SAFETY risk detected → technician search blocked until acknowledged')
        void say(M.safety(lang))
        break
      case 'needService': void say(M.askService(lang)); break
      case 'needVillage': void say(st.villageOptions.length > 1 ? M.chooseVillage(lang, st.villageOptions) : M.askVillage(lang)); break
      case 'confirmIntent': void say(M.readback(lang, st.service as Trade, st.village as Village, st.vehicleNoun)); break
      case 'searching': {
        void say(M.searching(lang))
        const t = setTimeout(() => {
          const m = searchProviders(storeRef.current.providers, st.service as Trade, st.village as Village)
          log(`Search ${st.service} near ${st.village}: ${m.length ? m.map((x) => `${x.provider.name} (${x.distanceKm} km)`).join(', ') : 'NONE within reach → community discovery'}`)
          dispatch({ type: 'SEARCH_DONE', matches: m })
        }, 1400)
        return () => clearTimeout(t)
      }
      case 'requesting': {
        const p = storeRef.current.providers.find((x) => x.id === st.providerId)
        if (!p) break
        setDebug({ selectedProvider: p.name, bookingStatus: 'Request sent (awaiting technician)' })
        const key = `${flowNonce.current}:${p.id}:${st.matchIdx}`
        if (jobReq.current?.key !== key) {
          const id = uid('jr')
          jobReq.current = { key, id }
          const m = st.matches[st.matchIdx]
          storeRef.current.addRequest({
            id, kind: 'job', providerId: p.id, trade: st.service as Trade, village: st.village as Village, problemSummary: st.problemSummary,
            distanceKm: m?.distanceKm ?? distanceKm(p.village, st.village as Village), createdAt: new Date().toISOString(), status: 'pending',
          })
          log(`Job request sent to ${p.name} → waiting for an answer on the Mistri tab`)
        }
        void say(M.sending(lang, p.name))
        // Demo Mode has nobody on the Mistri tab, so the technician auto-accepts there.
        if (!demoFast.current) break
        const t = setTimeout(() => answerJob(true), 3500)
        return () => clearTimeout(t)
      }
      case 'techDeclined': {
        const p = storeRef.current.providers.find((x) => x.id === st.providerId)
        void say(M.techDeclined(lang, p?.name ?? ''))
        break
      }
      case 'confirmBooking': {
        const p = storeRef.current.providers.find((x) => x.id === st.providerId)
        setDebug({ selectedProvider: p?.name ?? '', bookingStatus: 'Technician accepted — awaiting household confirmation' })
        void say(M.accepted(lang, p?.name ?? ''))
        break
      }
      case 'noBooking':
        setDebug({ bookingStatus: 'Household declined — NO booking created' })
        log('Household declined → no booking created')
        void say(M.noBooking(lang))
        break
      case 'rating': void say(M.status(lang, 'Done', '')); break
      case 'thanks': void say(M.thanks(lang, st.rating ?? 0)); break
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.step])

  // results: announce each provider as the user cycles
  useEffect(() => {
    if (s.step !== 'results') return
    const m = s.matches[s.matchIdx]
    if (!m) return
    setDebug({ selectedProvider: m.provider.name })
    void say(M.found(L, m.provider.name, m.distanceKm, m.etaMin, m.provider.visitCharge))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.step, s.matchIdx])

  // community discovery sub-flow
  useEffect(() => {
    if (s.step !== 'community') return
    const c = s.community
    let t: ReturnType<typeof setTimeout> | undefined
    switch (c.phase) {
      case 'asking': {
        void say(M.noneListed(L, s.village as Village, s.service as Trade))
        const key = `${flowNonce.current}:${c.attempt}`
        if (refReq.current?.key !== key) {
          const id = uid('rr')
          refReq.current = { key, id }
          storeRef.current.addRequest({
            id, kind: 'referral', trade: s.service as Trade, village: s.village as Village, problemSummary: s.problemSummary,
            createdAt: new Date().toISOString(), status: 'open',
          })
          log(`Community discovery: request posted to referral partners near ${s.village} → answer on the Referral tab`)
        }
        if (demoFast.current) t = setTimeout(simulatePartnerReply, 2800)
        break
      }
      case 'replied':
        if (c.referral) {
          setDebug({ referralSource: { partnerId: c.referral.partner.id, partnerName: c.referral.partner.name, partnerVillage: c.referral.partner.village, note: c.referral.quote } })
          say(M.partnerSaid(L, c.referral.partner.name, c.referral.quote)).then(() => { t = setTimeout(() => dispatch({ type: 'CALL_TECH' }), 700) })
        }
        break
      case 'calling':
        log(`Consent call to ${c.referral?.name}: Q1 can you take this job? (answered on the Mistri tab)`)
        void say(M.callingTech(L, c.referral?.name ?? ''))
        break
      case 'q2':
        log('Consent Q2: may we share your number on Kivo?')
        break
      case 'added':
        say(M.added(L, c.referral?.name ?? '')).then(() => { t = setTimeout(() => dispatch({ type: 'GO_CONFIRM_BOOKING' }), 600) })
        break
      case 'refused':
        log(`${c.referral?.name} declined → NOT added to the network`)
        void say(M.refused(L, c.referral?.name ?? ''))
        break
      case 'none':
        void say(M.noReferral(L))
        break
    }
    return () => { if (t) clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.step, s.community.phase, s.community.attempt])

  // booking status progression (simulated)
  useEffect(() => {
    if (s.step !== 'booked' || !booking) return
    setDebug({ bookingStatus: booking.status })
    const name = provider?.name ?? ''
    const line = booking.status === 'Booked' ? M.booked(L, name, booking.etaMin) : booking.status === 'Done' ? '' : M.status(L, booking.status, name)
    if (booking.status === 'Done') { dispatch({ type: 'WORK_DONE' }); return }
    let t: ReturnType<typeof setTimeout> | undefined
    let alive = true
    say(line).then(() => {
      // The technician moves the job along from the Mistri tab. Only Demo Mode advances by itself.
      if (!alive || !demoFast.current) return
      t = setTimeout(() => nextStatus(), 1800)
    })
    return () => { alive = false; if (t) clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.step, booking?.status])

  // Tell the app when the household has to act (e.g. confirm after the technician accepted on the Mistri tab).
  const needsUser = ['confirmBooking', 'techDeclined', 'rating'].includes(s.step) || (s.step === 'community' && ['refused', 'none'].includes(s.community.phase))
  useEffect(() => { onNeedsUser?.(needsUser) }, [needsUser, onNeedsUser])

  /* ------------------------------------------- shared requests (other tabs) */

  // The technician answered the job request (Mistri tab, demo phone, or Demo Mode).
  useEffect(() => {
    // Look the request up fresh: the render-time copy can still point at the previous request.
    const r = storeRef.current.requests.find((x): x is JobRequest => isJob(x) && x.id === jobReq.current?.id)
    if (s.step !== 'requesting' || !r || r.providerId !== sRef.current.providerId) return
    if (r.status === 'accepted') respondAsTech(true, 'manual')
    else if (r.status === 'declined') respondAsTech(false, 'manual')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.step, myJobReq?.status])

  // The referral request moved on: a partner recommended someone, then that person answered the consent call.
  useEffect(() => {
    const myRefReq = storeRef.current.requests.find((x): x is ReferralRequest => isReferral(x) && x.id === refReq.current?.id)
    if (s.step !== 'community' || !myRefReq) return
    const c = s.community
    if (c.phase === 'asking' && myRefReq.status !== 'open' && myRefReq.status !== 'cancelled') {
      const r = toReferral(myRefReq, storeRef.current.partners)
      if (r) { log(`${r.partner.name} recommended: "${r.quote}"`); dispatch({ type: 'REFERRAL_REPLY', referral: r }) }
      return
    }
    if (!['calling', 'q1', 'q2'].includes(c.phase)) return
    // Replay the technician's answers into the flow, in order.
    if (myRefReq.jobConsent !== undefined && c.job === undefined) dispatch({ type: 'TECH_ANSWER', yes: myRefReq.jobConsent })
    if (myRefReq.jobConsent && myRefReq.shareConsent !== undefined && c.share === undefined) dispatch({ type: 'TECH_ANSWER', yes: myRefReq.shareConsent })
    if (myRefReq.status === 'joined' && myRefReq.providerId) {
      techAcceptedAt.current = new Date().toISOString()
      log(`Provider CREATED: ${myRefReq.candidateName} · Community-referred · consent given`)
      dispatch({ type: 'COMMUNITY_ADDED', providerId: myRefReq.providerId })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.step, s.community.phase, myRefReq?.status, myRefReq?.jobConsent, myRefReq?.shareConsent])

  // Offline: tell the household the request is saved; when the network returns, tell them it was sent.
  const waitingReq = s.step === 'requesting' ? myJobReq : s.step === 'community' ? myRefReq : undefined
  const queued = !!waitingReq?.queued
  const wasQueued = useRef(false)
  useEffect(() => {
    if (queued && !wasQueued.current) { log('No network → request saved on this phone (queued)'); void say(M.savedOffline(L)) }
    if (!queued && wasQueued.current && waitingReq) { log('Network back → saved request sent'); void say(M.sentNow(L)) }
    wasQueued.current = queued
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queued])

  /** Answer the job request as the technician (demo phone on this screen, or Demo Mode). */
  function answerJob(accept: boolean) {
    const r = storeRef.current.requests.find((x): x is JobRequest => isJob(x) && x.id === jobReq.current?.id)
    if (r?.status === 'pending') storeRef.current.putRequest({ ...r, status: accept ? 'accepted' : 'declined' })
  }

  /** Demo stand-in for a shopkeeper answering on the Referral tab. */
  function simulatePartnerReply() {
    const st = sRef.current
    const r = storeRef.current.requests.find((x): x is ReferralRequest => isReferral(x) && x.id === refReq.current?.id)
    if (!r || r.status !== 'open') return
    const sim = st.community.attempt >= 3 ? null : simulateReferral(storeRef.current.partners, st.service as Trade, st.village as Village, st.community.attempt)
    if (!sim) { storeRef.current.putRequest({ ...r, status: 'cancelled' }); dispatch({ type: 'REFERRAL_REPLY', referral: null }); return }
    storeRef.current.putRequest(recommend(r, sim.partner, sim.name, sim.landmark, sim.quote))
  }

  /** Close anything this household was still waiting on. */
  function cancelOpenRequests() {
    for (const ref of [jobReq.current, refReq.current]) {
      const r = storeRef.current.requests.find((x) => x.id === ref?.id)
      if (r && (r.status === 'pending' || r.status === 'open' || r.status === 'recommended')) storeRef.current.putRequest({ ...r, status: 'cancelled' } as typeof r)
    }
  }

  /* -------------------------------------------------------------- actions */

  function nextStatus() {
    const b = storeRef.current.bookings.find((x) => x.id === sRef.current.bookingId)
    if (!b || b.issue === 'no-show') return
    const i = BOOKING_STATUSES.indexOf(b.status)
    if (i < BOOKING_STATUSES.length - 1) {
      const next = BOOKING_STATUSES[i + 1]
      storeRef.current.updateBooking(b.id, { status: next })
      log(`Booking status → ${next} (Demo: simulated)`)
    }
  }

  function respondAsTech(accept: boolean, how: 'auto' | 'manual') {
    if (sRef.current.step !== 'requesting') return
    const p = storeRef.current.providers.find((x) => x.id === sRef.current.providerId)
    log(`${p?.name} ${accept ? 'ACCEPTED' : 'DECLINED'} the request (${how === 'auto' ? 'Demo auto-response' : 'Demo phone'})`)
    if (accept) techAcceptedAt.current = new Date().toISOString()
    dispatch({ type: 'TECH_RESPONSE', accept })
  }

  function householdConfirm(yes: boolean) {
    const st = sRef.current
    if (!yes) return dispatch({ type: 'HOUSEHOLD_CONFIRM', yes: false })
    const p = storeRef.current.providers.find((x) => x.id === st.providerId)
    if (!p || !st.village || !st.service) return
    const d = distanceKm(p.village, st.village)
    const now = new Date().toISOString()
    const b: Booking = {
      id: uid('bk'), providerId: p.id, village: st.village, trade: st.service, problemSummary: st.problemSummary,
      distanceKm: d, etaMin: etaMinutes(d), status: 'Booked', createdAt: now, householdConfirmedAt: now,
      technicianAcceptedAt: techAcceptedAt.current || now,
    }
    storeRef.current.addBooking(b)
    log(`BOOKED ${p.name} — both parties confirmed (booking ${b.id})`)
    dispatch({ type: 'HOUSEHOLD_CONFIRM', yes: true, bookingId: b.id })
  }

  /** Answer the consent call as the recommended technician (demo phone on this screen, or Demo Mode). */
  function techAnswer(yes: boolean) {
    const c = sRef.current.community
    if (!['calling', 'q1', 'q2'].includes(c.phase)) return
    const r = storeRef.current.requests.find((x): x is ReferralRequest => isReferral(x) && x.id === refReq.current?.id)
    if (!r) return
    log(`${r.candidateName} answered ${yes ? 'YES' : 'NO'} to ${r.jobConsent === undefined ? 'taking the job' : 'number sharing'}`)
    const res = answerConsent(r, yes, storeRef.current.partners.find((p) => p.id === r.partnerId))
    if (res.provider) storeRef.current.addProvider(res.provider)
    storeRef.current.putRequest(res.request)
  }

  /** Household reports a problem. It is saved on the technician's trust record. */
  function report(issue: 'no-show' | 'complaint') {
    const b = storeRef.current.bookings.find((x) => x.id === sRef.current.bookingId)
    if (!b || b.issue) return
    storeRef.current.updateBooking(b.id, { issue })
    log(`Household reported ${issue} for ${provider?.name} (booking ${b.id})`)
    void say(M.reported(L))
  }

  function rate(n: number) {
    const st = sRef.current
    if (st.bookingId) storeRef.current.updateBooking(st.bookingId, { rating: n })
    if (st.providerId) storeRef.current.rateProvider(st.providerId, n)
    log(`Rating ${n}/5 saved`)
    dispatch({ type: 'RATE', stars: n })
  }

  function startOver() {
    cancelOpenRequests()
    flowNonce.current += 1
    jobReq.current = null
    refReq.current = null
    dispatch({ type: 'RESET', lang: storeRef.current.lang }); setUserLine(null); voice.resetFailures()
  }

  /* ------------------------------------------------------- voice routing */

  function handleVoice(alts: string[], recLang: Lang, who?: string, isDemo?: boolean) {
    const st = sRef.current
    const text = alts[0] ?? ''
    setUserLine({ text, who, demo: isDemo })
    const yn = parseYesNo(text)
    const lang = st.transcript ? st.reqLang : storeRef.current.lang

    const tryRequest = (): boolean => {
      const parses = alts.map((a) => ({ a, p: parseRequest(a, recLang) })).sort((x, y) => y.p.intent.confidence - x.p.intent.confidence)
      const best = parses[0]
      const i = best.p.intent
      const useful = !!(i.service || i.village || best.p.villageCandidates.length > 1 || i.is_safety_risk)
      setDebug({ transcript: best.a, detectedLanguage: i.language, intent: i, corrections: best.p.corrections })
      log(`Intent ${useful ? '' : '(unusable) '}${JSON.stringify(i)}${best.p.corrections.length ? ` corrections: ${best.p.corrections.join(', ')}` : ''}`)
      if (!useful) return false
      if (['thanks', 'noBooking'].includes(st.step)) {
        flowNonce.current += 1; jobReq.current = null; refReq.current = null // a new request never reuses the old one's answers
        dispatch({ type: 'RESET', lang: storeRef.current.lang })
      }
      // Romanized mixed speech is ambiguous → reply in the user's chosen language; native script is decisive.
      const replyLang = /[ऀ-੿]/.test(best.a) ? (i.language as Lang) : storeRef.current.lang
      dispatch({ type: 'REQUEST', parse: best.p, transcript: best.a, replyLang })
      return true
    }
    const ok = () => voice.resetFailures()

    // Safety words interrupt any step that is not a fresh request (those go through the parser below).
    if (isSafetyRisk(text) && !['home', 'needService', 'needVillage', 'thanks', 'noBooking', 'safety'].includes(st.step)) {
      ok()
      log(`Safety words heard during "${st.step}" → interrupting`)
      dispatch({ type: 'SAFETY_INTERRUPT' })
      return
    }

    switch (st.step) {
      case 'home': case 'needService': case 'needVillage': case 'thanks': case 'noBooking':
        if (tryRequest()) ok(); else voice.notUnderstood()
        return
      case 'safety':
        if (yn === 'yes' || /safe|surakhit|surakshit|theek|ठीक|ਠੀਕ/i.test(text)) { ok(); dispatch({ type: 'SAFETY_ACK' }) } else voice.notUnderstood()
        return
      case 'confirmIntent':
        if (yn === 'yes') { ok(); dispatch({ type: 'CONFIRM_INTENT', yes: true }); return }
        // "Nahi, Shutrana vich" → treat as a correction
        if (tryRequest()) { ok(); return }
        if (yn === 'no') { ok(); dispatch({ type: 'CONFIRM_INTENT', yes: false }); return }
        voice.notUnderstood()
        return
      case 'results':
        if (/\b(hor|another|dusra|doosra|aur|next|koi hor)\b/i.test(text) || yn === 'no') { ok(); dispatch({ type: 'FIND_ANOTHER' }) }
        else if (yn === 'yes') { ok(); dispatch({ type: 'BOOK' }) }
        else voice.notUnderstood()
        return
      case 'techDeclined':
        if (yn === 'yes') { ok(); dispatch({ type: 'FIND_ANOTHER' }) } else if (yn === 'no') { ok(); startOver() } else voice.notUnderstood()
        return
      case 'confirmBooking':
        if (yn) { ok(); householdConfirm(yn === 'yes') } else voice.notUnderstood()
        return
      case 'community':
        if (yn && ['calling', 'q1', 'q2'].includes(st.community.phase)) { ok(); techAnswer(yn === 'yes') } else voice.notUnderstood()
        return
      case 'rating': {
        const r = parseRating(text)
        if (r) { ok(); rate(r) } else { void say(M.ratingRetry(lang)); voice.notUnderstood() }
        return
      }
      default:
        return
    }
  }
  const voiceRef = useRef(handleVoice)
  voiceRef.current = handleVoice
  const onFinal = useCallback((alts: string[], l: Lang) => voiceRef.current(alts, l), [])

  /* --------------------------------------------------------- demo runner */

  useEffect(() => {
    if (!demo) return
    let cancelled = false
    const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
    const guard = () => { if (cancelled) throw new Error('cancelled') }
    const waitFor = async (pred: (st: FlowState) => boolean, timeout = 30000) => {
      const t0 = Date.now()
      while (!pred(sRef.current)) { guard(); if (Date.now() - t0 > timeout) throw new Error(`timeout at step ${sRef.current.step}`); await sleep(100) }
    }
    const settle = async (min = 1300) => { await sleep(150); await Promise.all([speechRef.current, sleep(min)]); await sleep(350); guard() }
    const utter = async (text: string, who?: string) => {
      for (let i = 1; i <= text.length; i += 2) { guard(); setSimInterim(text.slice(0, i)); await sleep(35) }
      setSimInterim(text); await sleep(400); setSimInterim(undefined); guard()
      voiceRef.current([text], storeRef.current.lang, who, true)
    }
    const run = async () => {
      demoFast.current = true
      if (demo.kind !== 'C') storeRef.current.resetDemo()
      startOver()
      log(`▶ Demo ${demo.kind} started (simulated voice input)`)
      await sleep(900)
      if (demo.kind === 'A') {
        await utter(DEMO_UTTERANCES.A)
        await waitFor((x) => x.step === 'confirmIntent'); await settle()
        await utter('Haan')
        await waitFor((x) => x.step === 'results'); await settle()
        await utter('Haan, book karo')
        await waitFor((x) => x.step === 'confirmBooking'); await settle()
        await utter('Haan')
        await waitFor((x) => x.step === 'rating', 60000); await settle()
        await utter('Bahut vadhiya')
      } else if (demo.kind === 'B') {
        await utter(DEMO_UTTERANCES.B)
        await waitFor((x) => x.step === 'confirmIntent'); await settle()
        await utter('Haan')
        await waitFor((x) => x.step === 'community' && x.community.phase === 'calling', 40000); await settle()
        await utter('Haan ji, main kar sakda haan', 'Raju')
        await waitFor((x) => x.community.phase === 'q2'); await settle()
        await utter('Haan, share kar do', 'Raju')
        await waitFor((x) => x.step === 'confirmBooking', 40000); await settle()
        await utter('Haan')
        await waitFor((x) => x.step === 'booked')
      } else {
        await utter(DEMO_UTTERANCES.C)
        await waitFor((x) => x.step === 'confirmIntent'); await settle()
        await utter('Haan')
        await waitFor((x) => x.step === 'results' || x.step === 'community')
      }
      log(`■ Demo ${demo.kind} script finished`)
    }
    run().catch((e: Error) => { if (e.message !== 'cancelled') log(`Demo stopped: ${e.message}`) }).finally(() => { demoFast.current = false; setSimInterim(undefined); if (!cancelled) onDemoEnd() })
    return () => { cancelled = true; demoFast.current = false; setSimInterim(undefined) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo?.nonce])

  /* --------------------------------------------------------------- render */

  const mic = (label?: string) => <MicButton onFinal={onFinal} label={label} size="md" simulatedInterim={simInterim} />
  const conversation = s.step !== 'home' && (
    <div className="w-full space-y-3">
      {userLine && <UserSaid text={userLine.who ? `${userLine.who}: ${userLine.text}` : userLine.text} demo={userLine.demo} />}
      {kivoLine && s.step !== 'safety' && <KivoSays>{kivoLine}</KivoSays>}
    </div>
  )

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      {s.step === 'home' && (
        <>
          <div className="text-center pt-2">
            <h1 className="text-5xl font-extrabold text-kgreen tracking-tight">Kivo</h1>
            <p className="text-lg font-semibold opacity-80">{M.tagline(L)}</p>
          </div>
          {kivoLine && <KivoSays>{kivoLine}</KivoSays>}
          <MicButton onFinal={onFinal} simulatedInterim={simInterim} />
          <div className="grid grid-cols-2 gap-3 w-full">
            {FALLBACK_BUTTONS.map((b) => (
              <BigButton key={b.trade} tone="white" className="flex flex-col items-center py-4" onClick={() => { log(`Tap: ${b.label}`); dispatch({ type: 'SET_SERVICE', service: b.trade }) }}>
                <span className="text-4xl">{TRADE_ICON[b.trade]}</span>
                <span>{b.label}</span>
                <span className="text-sm font-normal opacity-70">{b.sub}</span>
              </BigButton>
            ))}
          </div>
          {DEMO_UI && <InsightBanner />}
        </>
      )}

      {s.step !== 'home' && conversation}

      {s.step === 'safety' && (
        <div className="w-full rounded-3xl bg-[#fdecea] border-4 border-[#C62828] p-5 space-y-4" role="alert">
          <div className="text-3xl font-extrabold text-[#C62828]">⚠️ Khatra! / Danger</div>
          <p className="text-xl font-semibold leading-snug">{M.safety(L)}</p>
          <a href="tel:112" className="block text-center rounded-2xl bg-[#C62828] text-white text-4xl font-extrabold py-5 border-b-4 border-[#8e1c1c]">📞 112</a>
          <BigButton className="w-full" onClick={() => dispatch({ type: 'SAFETY_ACK' })}>{M.safeAck(L)}</BigButton>
          {mic()}
        </div>
      )}

      {s.step === 'needService' && (
        <>
          {mic()}
          <div className="grid grid-cols-2 gap-3 w-full">
            {FALLBACK_BUTTONS.map((b) => (
              <BigButton key={b.trade} tone="white" className="flex flex-col items-center" onClick={() => dispatch({ type: 'SET_SERVICE', service: b.trade })}>
                <span className="text-4xl">{TRADE_ICON[b.trade]}</span>{b.label}
              </BigButton>
            ))}
          </div>
        </>
      )}

      {s.step === 'needVillage' && (
        <>
          {mic()}
          <div className={`grid gap-3 w-full ${s.villageOptions.length > 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {(s.villageOptions.length > 1 ? s.villageOptions : [...VILLAGES]).map((v) => (
              <BigButton key={v} tone={s.villageOptions.length > 1 ? 'saffron' : 'white'} onClick={() => dispatch({ type: 'SET_VILLAGE', village: v })}>📍 {v}</BigButton>
            ))}
          </div>
        </>
      )}

      {s.step === 'confirmIntent' && s.service && s.village && (
        <>
          <div className="w-full bg-white rounded-3xl border-2 border-kgreen/30 p-5 flex items-center gap-4">
            <span className="text-5xl">{TRADE_ICON[s.service]}</span>
            <div>
              <div className="text-2xl font-extrabold">{TRADE_NAME[s.service]}</div>
              <div className="text-xl">📍 {s.village}</div>
              {s.safety && <div className="text-sm text-[#C62828] font-bold">⚠️ safety acknowledged</div>}
            </div>
          </div>
          <YesNo onYes={() => dispatch({ type: 'CONFIRM_INTENT', yes: true })} onNo={() => dispatch({ type: 'CONFIRM_INTENT', yes: false })} />
          {mic()}
        </>
      )}

      {s.step === 'searching' && <Spinner label={`${M.searching(L)} (≤ 10 km)`} />}

      {s.step === 'results' && s.matches[s.matchIdx] && (
        <>
          <ProviderCard m={s.matches[s.matchIdx]} lang={L} offline={!store.online} onBook={() => dispatch({ type: 'BOOK' })} onAnother={() => dispatch({ type: 'FIND_ANOTHER' })} />
          {(s.matches.length > 1 || DEMO_UI) && <div className="text-sm opacity-60">{s.matchIdx + 1} / {s.matches.length} <DemoTag label="Demo data" /></div>}
          {mic()}
        </>
      )}

      {s.step === 'community' && !queued && (
        <CommunityView s={s} lang={L} request={myRefReq} onTechAnswer={techAnswer} onSimulate={simulatePartnerReply} onRetry={() => { cancelOpenRequests(); dispatch({ type: 'COMMUNITY_RETRY' }) }} onStartOver={startOver} mic={mic} />
      )}

      {queued && <SavedOffline lang={L} />}

      {s.step === 'requesting' && provider && !queued && (
        <>
          <Spinner label={M.waitingFor(L, provider.name)} />
          {DEMO_UI && (
          <PhoneSim title={`${provider.name}'s phone`}>
            <div className="text-lg font-bold">🔔 Nawi job – {TRADE_NAME[provider.trade]}</div>
            <div>📍 {s.village} · {distanceKm(provider.village, s.village as Village)} km</div>
            <div className="text-sm opacity-70">👉 {provider.name} answers on the <b>Mistri</b> tab, or answer here:</div>
            <div className="grid grid-cols-2 gap-2">
              <BigButton onClick={() => answerJob(true)}>Accept</BigButton>
              <BigButton tone="white" onClick={() => answerJob(false)}>Decline</BigButton>
            </div>
          </PhoneSim>
          )}
        </>
      )}

      {s.step === 'techDeclined' && (
        <>
          <YesNo onYes={() => dispatch({ type: 'FIND_ANOTHER' })} onNo={startOver} />
          {mic()}
        </>
      )}

      {s.step === 'confirmBooking' && provider && (
        <>
          <div className="w-full bg-white rounded-3xl border-2 border-kgreen/30 p-5 space-y-2">
            <div className="text-2xl font-extrabold">{TRADE_ICON[provider.trade]} {provider.name}</div>
            <VerificationBadge v={provider.verification} />
            <div className="pt-2 space-y-1 text-lg">
              <div>✅ {provider.name} – accepted</div>
              <div>⬜ Tusi / You – confirm?</div>
            </div>
            <div className="text-sm opacity-70">Booking only happens when both agree.</div>
          </div>
          <YesNo onYes={() => householdConfirm(true)} onNo={() => householdConfirm(false)} />
          {mic()}
        </>
      )}

      {s.step === 'booked' && booking && provider && <BookedView booking={booking} provider={provider} onNext={nextStatus} onReport={report} onStartOver={startOver} />}

      {s.step === 'rating' && (
        <>
          <Stars onPick={rate} />
          {mic('1 – 5 ?')}
        </>
      )}

      {(s.step === 'thanks' || s.step === 'noBooking') && (
        <>
          {s.step === 'thanks' && <Stars value={s.rating} onPick={() => {}} />}
          <BigButton className="w-full" onClick={startOver}>🏠 {M.startOver(L)}</BigButton>
        </>
      )}

      {s.step !== 'home' && !['booked', 'thanks', 'noBooking'].includes(s.step) && (
        <button className="text-base underline opacity-60 py-2" onClick={startOver}>✖ {M.startOver(L)}</button>
      )}
    </div>
  )
}

function SavedOffline({ lang }: { lang: Lang }) {
  return (
    <div className="w-full rounded-3xl bg-[#fff4d6] border-2 border-ksaffron p-5 space-y-2 text-center" role="status">
      <div className="text-4xl">📵 💾</div>
      <div className="text-2xl font-extrabold">{lang === 'en-IN' ? 'Saved on this phone' : lang === 'hi-IN' ? 'Phone par save hai' : 'Phone te save hai'}</div>
      <div className="text-base">📶 Waiting for network… It sends by itself, even if you close the app.</div>
    </div>
  )
}

function InsightBanner() {
  return (
    <div className="w-full rounded-2xl bg-kgreen text-white p-4">
      <div className="text-lg font-extrabold">What if the technician isn't on Google?</div>
      <div className="text-sm opacity-90">Kivo asks trusted locals – shopkeepers, sarpanch – then gets the technician's consent and adds them, so the next household finds them instantly.</div>
    </div>
  )
}

function CommunityView({ s, lang, request, onTechAnswer, onSimulate, onRetry, onStartOver, mic }: {
  s: FlowState; lang: Lang; request?: ReferralRequest; onTechAnswer: (yes: boolean) => void; onSimulate: () => void
  onRetry: () => void; onStartOver: () => void; mic: (label?: string) => ReactNode
}) {
  const { partners, providers } = useStore()
  const c = s.community
  const village = s.village as Village
  const asked = partners.filter((p) => p.village === village).concat(partners.filter((p) => p.village !== village && distanceKm(p.village, village) <= 10))
  const busy = busyNearby(providers, s.service as Trade, village)
  const stage = { asking: 0, none: 0, replied: 1, calling: 2, q1: 2, q2: 2, refused: 2, added: 3 }[c.phase]
  const steps = ['Ask locals', 'Recommendation', 'Consent', 'Added to Kivo']
  return (
    <div className="w-full space-y-4">
      {DEMO_UI && <div className="rounded-2xl bg-kgreen text-white p-4">
        <div className="font-extrabold text-lg">🔎 What if the technician isn't on Google?</div>
        <div className="text-sm opacity-90">Community discovery: Kivo asks local referral partners.</div>
      </div>}
      <ol className="grid grid-cols-4 gap-1 text-center text-xs font-bold">
        {steps.map((t, i) => (
          <li key={t} className={`rounded-lg py-2 px-1 ${i < stage ? 'bg-kgreen text-white' : i === stage ? 'bg-ksaffron text-kink' : 'bg-[#e9e6dc] opacity-60'}`}>{i + 1}. {t}</li>
        ))}
      </ol>
      {busy.length > 0 && <div className="text-sm opacity-70">Listed but busy: {busy.map((b) => b.name).join(', ')}</div>}

      {c.phase === 'asking' && (
        <>
          <Spinner label="Finding someone nearby…" />
          <div className="space-y-2">
            {asked.map((p) => (
              <div key={p.id} className="bg-white rounded-xl px-4 py-2 flex justify-between items-center border border-kink/10">
                <span>{p.kind === 'shopkeeper' ? '🏪' : '🧓'} {p.name} · {p.village}</span>
                <span className="text-sm opacity-60">asking…</span>
              </div>
            ))}
          </div>
          {DEMO_UI ? (
            <>
              <div className="text-center text-base">👉 A shopkeeper or sarpanch answers on the <b>Referral</b> tab.</div>
              <button className="w-full text-sm underline opacity-60" onClick={onSimulate}>Simulate a reply (Demo)</button>
            </>
          ) : (
            <div className="text-center text-base">{M.askingLocals(lang)}</div>
          )}
        </>
      )}

      {c.referral && c.phase !== 'asking' && (
        <div className="bg-white rounded-2xl p-4 border-2 border-ksaffron">
          <div className="text-sm font-bold opacity-70">{c.referral.partner.kind === 'shopkeeper' ? '🏪' : '🧓'} {c.referral.partner.name} · {c.referral.partner.village}</div>
          <div className="text-2xl font-extrabold mt-1">“{c.referral.quote}”</div>
          <div className="text-sm mt-2">🔒 Phone number stays hidden until {c.referral.name} consents.</div>
        </div>
      )}

      {(c.phase === 'calling' || c.phase === 'q1' || c.phase === 'q2') && c.referral && !DEMO_UI && (
        <div className="bg-white rounded-2xl p-4 border-2 border-kgreen/30 space-y-1 text-lg">
          <div className="font-bold">📞 {M.callingTech(lang, c.referral.name)}</div>
          {request && <div className="text-base">Kamm / Job {request.jobConsent ? '✅' : '⏳'} · Number share {request.shareConsent ? '✅' : '⏳'}</div>}
        </div>
      )}

      {(c.phase === 'calling' || c.phase === 'q1' || c.phase === 'q2') && c.referral && DEMO_UI && (
        <PhoneSim title={`Kivo → ${c.referral.name}`}>
          <div className={`text-lg font-bold ${c.job ? 'opacity-50' : ''}`}>1. {M.q1(lang)} {c.job && '✅'}</div>
          {c.phase === 'q2' && <div className="text-lg font-bold">2. {M.q2(lang)}</div>}
          <div className="text-sm opacity-70">👉 {c.referral.name} answers on the <b>Mistri</b> tab, or answer here:</div>
          {request && <div className="text-sm">Job {request.jobConsent ? '✅' : '⏳'} · Number sharing {request.shareConsent ? '✅' : '⏳'}</div>}
          <YesNo onYes={() => onTechAnswer(true)} onNo={() => onTechAnswer(false)} />
          {mic(`${c.referral.name} – Haan / Nahi`)}
        </PhoneSim>
      )}

      {c.phase === 'added' && c.referral && (
        <div className="bg-kgreen/10 border-2 border-kgreen rounded-2xl p-4 text-lg">
          <div className="text-2xl font-extrabold text-kgreen">🤝 {c.referral.name} joined Kivo</div>
          <div>Community-referred via {c.referral.partner.name}</div>
          <div className="text-sm opacity-70">Job ✅ · Number sharing ✅ · consent saved</div>
        </div>
      )}

      {(c.phase === 'refused' || c.phase === 'none') && (
        <div className="space-y-3">
          {c.phase === 'refused' && <div className="bg-[#fdecea] rounded-2xl p-4 text-lg font-semibold">🚫 {M.refused(lang, c.referral?.name ?? '')}</div>}
          <BigButton className="w-full" tone="saffron" onClick={onRetry}>🔁 Hor partner ton puchho / Ask another</BigButton>
          <BigButton className="w-full" tone="white" onClick={onStartOver}>🏠 {M.startOver(lang)}</BigButton>
        </div>
      )}
    </div>
  )
}

function BookedView({ booking, provider, onNext, onReport, onStartOver }: { booking: Booking; provider: Provider; onNext: () => void; onReport: (i: 'no-show' | 'complaint') => void; onStartOver: () => void }) {
  const idx = BOOKING_STATUSES.indexOf(booking.status)
  return (
    <div className="w-full space-y-4">
      <div className="text-center rounded-3xl bg-kgreen text-white py-5">
        <div className="text-5xl font-extrabold tracking-widest">BOOKED</div>
        <div className="text-lg">{provider.name} · {TRADE_NAME[provider.trade]}</div>
      </div>
      <div className="grid grid-cols-4 gap-1 text-center">
        {BOOKING_STATUSES.map((st, i) => (
          <div key={st} className={`rounded-xl py-3 text-sm font-bold ${i <= idx ? 'bg-kgreen text-white' : 'bg-[#e9e6dc] opacity-60'}`}>
            {['📋', '🛵', '🏠', '✅'][i]}<br />{st}
          </div>
        ))}
      </div>
      <div className="bg-white rounded-2xl p-4 border border-kink/10 text-lg space-y-1">
        <div>⏱ ETA ~{booking.etaMin} min <DemoTag /> · {booking.distanceKm} km</div>
        <div>💰 ₹{provider.visitCharge} visit</div>
        <div>📞 {provider.phone.replace(' (Demo)', '')} <DemoTag label="Not a real number" always /></div>
        <VerificationBadge v={provider.verification} />
      </div>
      {DEMO_UI && <div className="text-center text-base">👉 {provider.name} updates this from the <b>Mistri</b> tab.</div>}
      {booking.issue ? (
        <div className="bg-[#fdecea] rounded-2xl p-3 text-center font-semibold">⚠ Reported: {booking.issue === 'no-show' ? 'did not come' : 'problem with the work'}. Saved on {provider.name}'s record.</div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <BigButton tone="white" className="text-base" onClick={() => onReport('no-show')}>⏰ Nahi aaye / Didn't come</BigButton>
          <BigButton tone="white" className="text-base" onClick={() => onReport('complaint')}>⚠ Shikayat / Complaint</BigButton>
        </div>
      )}
      {booking.issue === 'no-show'
        ? <BigButton className="w-full" onClick={onStartOver}>🔄 Hor mistri labho / Find someone else</BigButton>
        : DEMO_UI && <button className="w-full text-sm underline opacity-60" onClick={onNext}>⏭ Next status (Demo)</button>}
    </div>
  )
}
