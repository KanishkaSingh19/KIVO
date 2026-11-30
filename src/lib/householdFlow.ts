import type { Lang, ParseResult, Trade, Village } from './types'
import type { Match, SimulatedReferral } from './data'

/**
 * Household flow as a pure state machine. The LLM/parser only produces an Intent;
 * every booking / provider change is an explicit, user-confirmed transition here.
 */
export type Step =
  | 'home' | 'safety' | 'needService' | 'needVillage' | 'confirmIntent' | 'searching' | 'results'
  | 'community' | 'requesting' | 'techDeclined' | 'confirmBooking' | 'booked' | 'rating' | 'thanks' | 'noBooking'

export type CommunityPhase = 'asking' | 'replied' | 'calling' | 'q1' | 'q2' | 'added' | 'refused' | 'none'

export interface FlowState {
  step: Step
  reqLang: Lang
  transcript: string
  service: Trade | ''
  village: Village | ''
  villageOptions: Village[]
  problemSummary: string
  vehicleNoun?: string
  safety: boolean
  safetyAcked: boolean
  retry: boolean
  matches: Match[]
  matchIdx: number
  providerId: string
  community: { phase: CommunityPhase; referral: SimulatedReferral | null; attempt: number; job?: boolean; share?: boolean }
  bookingId: string
  rating?: number
  /** Where to return after a safety interrupt that happened mid-flow. */
  resumeStep?: Step
}

export const initialFlow = (lang: Lang): FlowState => ({
  step: 'home', reqLang: lang, transcript: '', service: '', village: '', villageOptions: [], problemSummary: '',
  safety: false, safetyAcked: false, retry: false, matches: [], matchIdx: 0, providerId: '',
  community: { phase: 'none', referral: null, attempt: 0 }, bookingId: '',
})

export type Action =
  | { type: 'RESET'; lang: Lang }
  | { type: 'REQUEST'; parse: ParseResult; transcript: string; replyLang?: Lang }
  | { type: 'SET_SERVICE'; service: Trade }
  | { type: 'SET_VILLAGE'; village: Village }
  | { type: 'SAFETY_ACK' }
  | { type: 'SAFETY_INTERRUPT' }
  | { type: 'CONFIRM_INTENT'; yes: boolean }
  | { type: 'SEARCH_DONE'; matches: Match[] }
  | { type: 'FIND_ANOTHER' }
  | { type: 'BOOK' }
  | { type: 'TECH_RESPONSE'; accept: boolean }
  | { type: 'HOUSEHOLD_CONFIRM'; yes: boolean; bookingId?: string }
  | { type: 'REFERRAL_REPLY'; referral: SimulatedReferral | null }
  | { type: 'CALL_TECH' }
  | { type: 'TECH_ANSWER'; yes: boolean }
  | { type: 'COMMUNITY_ADDED'; providerId: string }
  | { type: 'COMMUNITY_RETRY' }
  | { type: 'GO_CONFIRM_BOOKING' }
  | { type: 'WORK_DONE' }
  | { type: 'RATE'; stars: number }

/** Shown to technicians and partners when the household tapped a button instead of describing the problem. */
const TAPPED_SUMMARY: Record<Trade, string> = {
  plumber: 'water / plumbing problem', electrician: 'electrical problem', pump_mechanic: 'motor / pump problem', vehicle_mechanic: 'vehicle problem',
}

function advance(s: FlowState): FlowState {
  if (s.safety && !s.safetyAcked) return { ...s, step: 'safety' }
  if (!s.service) return { ...s, step: 'needService' }
  if (!s.village) return { ...s, step: 'needVillage' }
  return { ...s, step: 'confirmIntent' }
}

export function reducer(s: FlowState, a: Action): FlowState {
  switch (a.type) {
    case 'RESET':
      return initialFlow(a.lang)
    case 'REQUEST': {
      const i = a.parse.intent
      return advance({
        ...s,
        retry: false,
        reqLang: (a.replyLang || i.language || s.reqLang) as Lang,
        transcript: a.transcript,
        // merge: a follow-up answer ("Sanaur") keeps what we already know
        service: i.service || s.service,
        village: i.village || (a.parse.villageCandidates.length > 1 ? '' : s.village),
        villageOptions: a.parse.villageCandidates.length > 1 ? a.parse.villageCandidates : [],
        problemSummary: i.problem_summary || s.problemSummary,
        vehicleNoun: a.parse.vehicleNoun ?? s.vehicleNoun,
        safety: s.safety || i.is_safety_risk,
      })
    }
    case 'SET_SERVICE':
      return advance({ ...s, service: a.service, problemSummary: s.problemSummary || TAPPED_SUMMARY[a.service] })
    case 'SET_VILLAGE':
      return advance({ ...s, village: a.village, villageOptions: [] })
    case 'SAFETY_ACK':
      return s.resumeStep ? { ...s, safetyAcked: true, step: s.resumeStep, resumeStep: undefined } : advance({ ...s, safetyAcked: true })
    case 'SAFETY_INTERRUPT':
      // a danger word at ANY point stops the flow until acknowledged
      return { ...s, safety: true, safetyAcked: false, step: 'safety', resumeStep: ['home', 'needService', 'needVillage', 'thanks', 'noBooking'].includes(s.step) ? undefined : s.step }
    case 'CONFIRM_INTENT':
      return a.yes ? { ...s, step: 'searching' } : { ...initialFlow(s.reqLang), retry: true }
    case 'SEARCH_DONE':
      return a.matches.length
        ? { ...s, step: 'results', matches: a.matches, matchIdx: 0 }
        : { ...s, step: 'community', matches: [], community: { phase: 'asking', referral: null, attempt: 0 } }
    case 'FIND_ANOTHER':
      return s.matchIdx + 1 < s.matches.length
        ? { ...s, step: 'results', matchIdx: s.matchIdx + 1 }
        : { ...s, step: 'community', community: { phase: 'asking', referral: null, attempt: s.community.attempt } }
    case 'BOOK':
      return { ...s, step: 'requesting', providerId: s.matches[s.matchIdx]?.provider.id ?? s.providerId }
    case 'TECH_RESPONSE':
      return { ...s, step: a.accept ? 'confirmBooking' : 'techDeclined' }
    case 'HOUSEHOLD_CONFIRM':
      return a.yes && a.bookingId ? { ...s, step: 'booked', bookingId: a.bookingId } : { ...s, step: 'noBooking', bookingId: '' }
    case 'REFERRAL_REPLY':
      return { ...s, community: { ...s.community, phase: a.referral ? 'replied' : 'none', referral: a.referral, job: undefined, share: undefined } }
    case 'CALL_TECH':
      return { ...s, community: { ...s.community, phase: 'calling' } }
    case 'TECH_ANSWER': {
      const c = s.community
      if (c.phase === 'calling' || c.phase === 'q1') return { ...s, community: { ...c, job: a.yes, phase: a.yes ? 'q2' : 'refused' } }
      if (c.phase === 'q2') return { ...s, community: { ...c, share: a.yes, phase: a.yes ? 'q2' : 'refused' } } // 'added' only via COMMUNITY_ADDED
      return s
    }
    case 'COMMUNITY_ADDED':
      return { ...s, providerId: a.providerId, community: { ...s.community, phase: 'added' } }
    case 'COMMUNITY_RETRY':
      return { ...s, community: { phase: 'asking', referral: null, attempt: s.community.attempt + 1 } }
    case 'GO_CONFIRM_BOOKING':
      return { ...s, step: 'confirmBooking' }
    case 'WORK_DONE':
      return { ...s, step: 'rating' }
    case 'RATE':
      return { ...s, step: 'thanks', rating: a.stars }
  }
}
