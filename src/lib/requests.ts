import type { JobRequest, KivoRequest, Provider, ReferralPartner, ReferralRequest } from './types'
import { nextDemoPhone, uid, type SimulatedReferral } from './data'

/**
 * Pure helpers for the shared request inbox. Screens call these and write the result to the store;
 * every other tab sees the change through the store's cross-tab sync.
 */

export const isJob = (r: KivoRequest): r is JobRequest => r.kind === 'job'
export const isReferral = (r: KivoRequest): r is ReferralRequest => r.kind === 'referral'

/** Referral requests waiting for a shopkeeper / sarpanch. */
export const openReferrals = (rs: KivoRequest[]) => rs.filter(isReferral).filter((r) => r.status === 'open' && !r.queued)

/** Referral requests where Kivo is calling the recommended technician for consent. */
export const consentCalls = (rs: KivoRequest[]) => rs.filter(isReferral).filter((r) => r.status === 'recommended')

/** Job requests waiting for a registered technician to accept. */
export const pendingJobs = (rs: KivoRequest[]) => rs.filter(isJob).filter((r) => r.status === 'pending' && !r.queued)

/** Requests saved on this phone while offline, waiting for the network. */
export const queuedRequests = (rs: KivoRequest[]) => rs.filter((r) => r.queued && (r.status === 'pending' || r.status === 'open'))

/** A partner's recommendation. The technician is NOT added yet; consent comes next. */
export function recommend(r: ReferralRequest, partner: ReferralPartner, name: string, landmark: string, quote: string): ReferralRequest {
  return { ...r, status: 'recommended', partnerId: partner.id, candidateName: name, landmark, quote, jobConsent: undefined, shareConsent: undefined }
}

export interface ConsentResult {
  request: ReferralRequest
  /** Set only when the technician said yes to both questions. */
  provider?: Provider
}

/**
 * The recommended technician answers the next consent question:
 * 1) can you take this job?  2) may we share your number on Kivo?
 * Any "no" ends it and nothing is created. Two yeses create a Community-referred provider.
 */
export function answerConsent(r: ReferralRequest, yes: boolean, partner: ReferralPartner | undefined, now = new Date().toISOString()): ConsentResult {
  if (r.status !== 'recommended') return { request: r }
  if (r.jobConsent === undefined) {
    return { request: { ...r, jobConsent: yes, status: yes ? 'recommended' : 'refused' } }
  }
  if (!yes) return { request: { ...r, shareConsent: false, status: 'refused' } }
  const provider: Provider = {
    id: uid('p'), name: r.candidateName ?? 'Technician', trade: r.trade, village: partner?.village ?? r.village, serviceRadiusKm: 10,
    phone: nextDemoPhone(), visitCharge: 150, availability: 'Available', rating: 0, ratingCount: 0,
    verification: 'Community-referred',
    referralSource: partner ? { partnerId: partner.id, partnerName: partner.name, partnerVillage: partner.village, note: r.quote ?? '' } : undefined,
    consentAt: now, landmark: r.landmark, createdAt: now,
  }
  return { request: { ...r, shareConsent: true, status: 'joined', providerId: provider.id }, provider }
}

/** Turn a stored recommendation into the shape the household flow already understands. */
export function toReferral(r: ReferralRequest, partners: ReferralPartner[]): SimulatedReferral | null {
  const partner = partners.find((p) => p.id === r.partnerId)
  if (!partner || !r.candidateName) return null
  return { partner, name: r.candidateName, landmark: r.landmark ?? '', quote: r.quote ?? r.candidateName }
}
