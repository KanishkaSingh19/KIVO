import { describe, it, expect } from 'vitest'
import type { ReferralRequest } from '../types'
import { SEED_PARTNERS } from '../data'
import { answerConsent, consentCalls, openReferrals, recommend, toReferral } from '../requests'

const sharma = SEED_PARTNERS.find((p) => p.id === 'rp-sharma')!
const open: ReferralRequest = {
  id: 'rr-1', kind: 'referral', trade: 'electrician', village: 'Dakala', problemSummary: 'electrical problem: wiring fault',
  createdAt: '2026-11-29T10:00:00.000Z', status: 'open',
}

describe('shared requests – community discovery across tabs', () => {
  it('an open household request shows in the referral inbox, not as a consent call', () => {
    expect(openReferrals([open])).toHaveLength(1)
    expect(consentCalls([open])).toHaveLength(0)
  })

  it('a recommendation moves it to a consent call without adding anyone', () => {
    const r = recommend(open, sharma, 'Raju', 'bus stand de kol', 'Raju electrician, bus stand de kol.')
    expect(r.status).toBe('recommended')
    expect(r.providerId).toBeUndefined()
    expect(openReferrals([r])).toHaveLength(0)
    expect(consentCalls([r])).toHaveLength(1)
    expect(toReferral(r, SEED_PARTNERS)?.name).toBe('Raju')
  })

  it('two yeses create a Community-referred provider linked to the partner', () => {
    let r = recommend(open, sharma, 'Raju', 'bus stand de kol', 'Raju electrician, bus stand de kol.')
    const first = answerConsent(r, true, sharma)
    expect(first.provider).toBeUndefined()
    expect(first.request.jobConsent).toBe(true)
    r = first.request
    const second = answerConsent(r, true, sharma, '2026-11-29T10:05:00.000Z')
    expect(second.request.status).toBe('joined')
    expect(second.provider?.verification).toBe('Community-referred')
    expect(second.provider?.referralSource?.partnerName).toBe('Sharma General Store')
    expect(second.provider?.consentAt).toBe('2026-11-29T10:05:00.000Z')
    expect(second.request.providerId).toBe(second.provider?.id)
  })

  it('a "no" to either question creates nothing', () => {
    const r = recommend(open, sharma, 'Raju', '', 'Raju electrician.')
    const noJob = answerConsent(r, false, sharma)
    expect(noJob.request.status).toBe('refused')
    expect(noJob.provider).toBeUndefined()
    const noShare = answerConsent(answerConsent(r, true, sharma).request, false, sharma)
    expect(noShare.request.status).toBe('refused')
    expect(noShare.provider).toBeUndefined()
  })

  it('answers after the request is closed are ignored', () => {
    const closed = { ...recommend(open, sharma, 'Raju', '', 'Raju.'), status: 'cancelled' as const }
    expect(answerConsent(closed, true, sharma).request).toBe(closed)
  })
})

describe('offline queue', () => {
  it('a request saved offline is hidden from partners and technicians until it is sent', async () => {
    const { pendingJobs, queuedRequests } = await import('../requests')
    const queuedRef = { ...open, queued: true }
    const job = { id: 'jr-1', kind: 'job' as const, providerId: 'p-balwinder', trade: 'pump_mechanic' as const, village: 'Sanaur' as const,
      problemSummary: 'motor', distanceKm: 3, createdAt: open.createdAt, status: 'pending' as const, queued: true }
    expect(openReferrals([queuedRef])).toHaveLength(0)
    expect(pendingJobs([job])).toHaveLength(0)
    expect(queuedRequests([queuedRef, job])).toHaveLength(2)
    // network back → queued flag cleared → visible
    expect(openReferrals([{ ...queuedRef, queued: false }])).toHaveLength(1)
    expect(pendingJobs([{ ...job, queued: false }])).toHaveLength(1)
    expect(queuedRequests([{ ...job, queued: false }])).toHaveLength(0)
  })
})
