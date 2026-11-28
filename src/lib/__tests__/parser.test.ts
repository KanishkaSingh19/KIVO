import { describe, it, expect } from 'vitest'
import { parseRequest, parseRegistration, parseAvailability, parseReferral, parseRating, parseYesNo, matchVillages } from '../parser'
import { searchProviders, SEED_PROVIDERS, simulateReferral, SEED_PARTNERS } from '../data'

describe('acceptance – parser + search', () => {
  it('TEST 1: Sanaur motor → Balwinder', () => {
    const r = parseRequest('Saadi motor band ho gayi, paani nahi aa reha, Sanaur vich mechanic chahida.')
    expect(r.intent.service).toBe('pump_mechanic')
    expect(r.intent.village).toBe('Sanaur')
    expect(r.intent.language).toBe('pa-IN')
    expect(r.intent.is_safety_risk).toBe(false)
    const m = searchProviders(SEED_PROVIDERS, 'pump_mechanic', 'Sanaur')
    expect(m[0].provider.name).toBe('Balwinder Singh')
    expect(m[0].etaMin).toBe(16)
  })
  it('TEST 2: Dakala electrical → nobody listed → Raju referral', () => {
    const r = parseRequest('Light baar baar ja rahi hai, wiring kharab hai, Dakala se.')
    expect(r.intent.service).toBe('electrician')
    expect(r.intent.village).toBe('Dakala')
    expect(searchProviders(SEED_PROVIDERS, 'electrician', 'Dakala')).toHaveLength(0)
    const ref = simulateReferral(SEED_PARTNERS, 'electrician', 'Dakala')!
    expect(ref.partner.name).toBe('Sharma General Store')
    expect(ref.quote).toBe('Raju electrician, bus stand de kol.')
  })
  it('TEST 3: fuzzy Sanor/motar', () => {
    const r = parseRequest('Sanor vich motar kharab hai.')
    expect(r.intent.village).toBe('Sanaur')
    expect(r.intent.service).toBe('pump_mechanic')
    expect(r.corrections).toEqual(expect.arrayContaining(['motar → motor', 'sanor → Sanaur']))
  })
  it('TEST 4: current lag gaya → safety', () => {
    expect(parseRequest('Current lag gaya.').intent.is_safety_risk).toBe(true)
    expect(parseRequest('Light vi nahi aa rahi, current nahi hai').intent.is_safety_risk).toBe(false)
  })
  it('TEST 5: availability', () => {
    expect(parseAvailability('Hun free haan.')).toBe('Available')
    expect(parseAvailability('Aaj busy haan.')).toBe('Busy')
  })
  it('registration', () => {
    const r = parseRegistration('Mera naam Harpreet, plumber, Ghanaur, 15 kilometer.')
    expect(r).toMatchObject({ name: 'Harpreet', trade: 'plumber', village: 'Ghanaur', serviceRadiusKm: 15 })
  })
  it('referral', () => {
    expect(parseReferral('Raju electrician, bus stand de kol.')).toMatchObject({ name: 'Raju', trade: 'electrician', landmark: 'bus stand de kol' })
  })
  it('ambiguous village asks', () => {
    expect(matchVillages('Sanaur ya Shutrana road te motor kharab').villages.sort()).toEqual(['Sanaur', 'Shutrana'])
    expect(parseRequest('Sanaur ya Shutrana road te motor kharab').intent.village).toBe('')
  })
  it('rating & yes/no', () => {
    expect(parseRating('4')).toBe(4)
    expect(parseRating('Chaar')).toBe(4)
    expect(parseRating('Bahut vadhiya')).toBe(5)
    expect(parseYesNo('Haan, book karo')).toBe('yes')
    expect(parseYesNo('nahi')).toBe('no')
    expect(parseYesNo('theek nahi')).toBe('no')
  })
  it('native scripts', () => {
    const r = parseRequest('ਸਾਡੀ ਮੋਟਰ ਬੰਦ ਹੋ ਗਈ, ਸਨੌਰ ਵਿੱਚ')
    expect(r.intent).toMatchObject({ service: 'pump_mechanic', village: 'Sanaur', language: 'pa-IN' })
    const h = parseRequest('डकाला में बिजली की वायरिंग खराब है')
    expect(h.intent).toMatchObject({ service: 'electrician', village: 'Dakala', language: 'hi-IN' })
  })
})
