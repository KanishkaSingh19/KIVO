import { describe, it, expect } from 'vitest'
import { initialFlow, reducer, type Action, type FlowState } from '../householdFlow'
import { parseRequest } from '../parser'
import { searchProviders, SEED_PROVIDERS, SEED_PARTNERS, simulateReferral } from '../data'

const run = (actions: Action[], s: FlowState = initialFlow('pa-IN')) => actions.reduce(reducer, s)
const req = (t: string): Action => ({ type: 'REQUEST', parse: parseRequest(t), transcript: t })

describe('acceptance – flow', () => {
  it('TEST 4: safety flow comes BEFORE search', () => {
    let s = run([req('Current lag gaya.')])
    expect(s.step).toBe('safety')
    s = reducer(s, { type: 'CONFIRM_INTENT', yes: true }) // cannot skip ahead to search…
    expect(s.step).not.toBe('results')
    s = run([req('Current lag gaya.'), { type: 'SAFETY_ACK' }])
    expect(s.step).toBe('needVillage') // electrician known, village still missing
  })
  it('safety interrupt mid-flow returns to the same step after ack', () => {
    const t = 'Saadi motor band ho gayi, Sanaur vich mechanic chahida.'
    let s = run([req(t), { type: 'CONFIRM_INTENT', yes: true }, { type: 'SEARCH_DONE', matches: searchProviders(SEED_PROVIDERS, 'pump_mechanic', 'Sanaur') }, { type: 'SAFETY_INTERRUPT' }])
    expect(s.step).toBe('safety')
    s = reducer(s, { type: 'SAFETY_ACK' })
    expect(s.step).toBe('results')
  })
  it('TEST 8: technician accepts but household declines → no booking', () => {
    const t = 'Saadi motor band ho gayi, paani nahi aa reha, Sanaur vich mechanic chahida.'
    const s = run([req(t), { type: 'CONFIRM_INTENT', yes: true },
      { type: 'SEARCH_DONE', matches: searchProviders(SEED_PROVIDERS, 'pump_mechanic', 'Sanaur') },
      { type: 'BOOK' }, { type: 'TECH_RESPONSE', accept: true }, { type: 'HOUSEHOLD_CONFIRM', yes: false }])
    expect(s.step).toBe('noBooking')
    expect(s.bookingId).toBe('')
  })
  it('TEST 7: referred technician refuses → not added', () => {
    const t = 'Light baar baar ja rahi hai, wiring kharab hai, Dakala se.'
    let s = run([req(t), { type: 'CONFIRM_INTENT', yes: true }, { type: 'SEARCH_DONE', matches: [] }])
    expect(s.step).toBe('community')
    s = run([{ type: 'REFERRAL_REPLY', referral: simulateReferral(SEED_PARTNERS, 'electrician', 'Dakala') }, { type: 'CALL_TECH' }, { type: 'TECH_ANSWER', yes: false }], s)
    expect(s.community.phase).toBe('refused')
    expect(s.providerId).toBe('')
    // job yes but number-sharing no → also refused
    s = run([{ type: 'COMMUNITY_RETRY' }, { type: 'REFERRAL_REPLY', referral: simulateReferral(SEED_PARTNERS, 'electrician', 'Dakala') }, { type: 'CALL_TECH' }, { type: 'TECH_ANSWER', yes: true }, { type: 'TECH_ANSWER', yes: false }], s)
    expect(s.community.phase).toBe('refused')
  })
  it('readback text for TEST 1', async () => {
    const { M } = await import('../i18n')
    expect(M.readback('pa-IN', 'pump_mechanic', 'Sanaur')).toBe('ਤੁਹਾਡੀ ਮੋਟਰ ਖ਼ਰਾਬ ਹੈ, ਸਨੌਰ ਵਿੱਚ ਮੋਟਰ ਮਕੈਨਿਕ ਚਾਹੀਦਾ ਹੈ। ਠੀਕ ਹੈ?')
    expect(M.readback('hi-IN', 'pump_mechanic', 'Sanaur')).toBe('आपकी मोटर ख़राब है, सनौर में मोटर मैकेनिक चाहिए। ठीक है?')
    expect(M.readback('en-IN', 'pump_mechanic', 'Sanaur')).toBe('Your motor is not working. You need a pump mechanic in Sanaur. Is that right?')
  })
})
