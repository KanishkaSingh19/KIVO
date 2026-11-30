import type { Provider, ReferralPartner, Trade, Village } from './types'

/** DEMO distances in km (section 13). Symmetric. */
const PAIRS: [Village, Village, number][] = [
  ['Sanaur', 'Bahadurgarh', 8],
  ['Sanaur', 'Devigarh', 14],
  ['Sanaur', 'Dakala', 18],
  ['Bahadurgarh', 'Dakala', 20],
  ['Sanaur', 'Ghanaur', 25],
]

export function distanceKm(a: Village, b: Village): number {
  if (a === b) return 3
  const p = PAIRS.find(([x, y]) => (x === a && y === b) || (x === b && y === a))
  return p ? p[2] : 30
}

/** Simulated ETA: 10 minutes + 2 minutes per km. */
export const etaMinutes = (km: number) => 10 + 2 * km

export const FIRST_SEARCH_RADIUS_KM = 10

const SEED_TIME = '2026-11-01T09:00:00.000Z'

export const SEED_PROVIDERS: Provider[] = [
  {
    id: 'p-balwinder', name: 'Balwinder Singh', trade: 'pump_mechanic', village: 'Sanaur', serviceRadiusKm: 15,
    phone: '+91 90000 00101 (Demo)', visitCharge: 200, availability: 'Available', rating: 4.6, ratingCount: 23, jobsDone: 26,
    verification: 'Phone-verified', createdAt: SEED_TIME,
  },
  {
    id: 'p-harpreet-kaur', name: 'Harpreet Kaur', trade: 'electrician', village: 'Bahadurgarh', serviceRadiusKm: 15,
    phone: '+91 90000 00102 (Demo)', visitCharge: 150, availability: 'Available', rating: 4.4, ratingCount: 11, jobsDone: 12, noShows: 1,
    verification: 'Self-registered', createdAt: SEED_TIME,
  },
  {
    id: 'p-gurdev', name: 'Gurdev Singh', trade: 'plumber', village: 'Ghanaur', serviceRadiusKm: 12,
    phone: '+91 90000 00103 (Demo)', visitCharge: 180, availability: 'Busy', rating: 4.2, ratingCount: 8, jobsDone: 9,
    verification: 'Self-registered', createdAt: SEED_TIME,
  },
]

export const SEED_PARTNERS: ReferralPartner[] = [
  { id: 'rp-sharma', name: 'Sharma General Store', kind: 'shopkeeper', village: 'Dakala' },
  { id: 'rp-sanaur', name: 'Sarpanch Gurnam Singh', kind: 'sarpanch', village: 'Sanaur' },
  { id: 'rp-bahadurgarh', name: 'Bains Kiryana Store', kind: 'shopkeeper', village: 'Bahadurgarh' },
  { id: 'rp-ghanaur', name: 'Sarpanch Jaswinder Kaur', kind: 'sarpanch', village: 'Ghanaur' },
  { id: 'rp-devigarh', name: 'Mittal Hardware', kind: 'shopkeeper', village: 'Devigarh' },
  { id: 'rp-shutrana', name: 'Sarpanch Mohinder Singh', kind: 'sarpanch', village: 'Shutrana' },
]

export interface Match {
  provider: Provider
  distanceKm: number
  etaMin: number
  withinFirstRadius: boolean
}

/**
 * Search: first pass = available providers within 10 km. Second pass = providers
 * further away whose own service radius still covers the household.
 */
export function searchProviders(providers: Provider[], trade: Trade, village: Village): Match[] {
  const all = providers
    .filter((p) => p.trade === trade && p.availability === 'Available')
    .map((p) => {
      const d = distanceKm(p.village, village)
      return { provider: p, distanceKm: d, etaMin: etaMinutes(d), withinFirstRadius: d <= FIRST_SEARCH_RADIUS_KM }
    })
  const near = all.filter((m) => m.withinFirstRadius)
  const far = all.filter((m) => !m.withinFirstRadius && m.distanceKm <= m.provider.serviceRadiusKm)
  const byScore = (a: Match, b: Match) => a.distanceKm - b.distanceKm || b.provider.rating - a.provider.rating
  return [...near.sort(byScore), ...far.sort(byScore)]
}

/** Busy providers that would otherwise match — shown so the user understands why. */
export function busyNearby(providers: Provider[], trade: Trade, village: Village): Provider[] {
  return providers.filter((p) => p.trade === trade && p.availability === 'Busy' && distanceKm(p.village, village) <= Math.max(FIRST_SEARCH_RADIUS_KM, p.serviceRadiusKm))
}

/* ----------------------------------------- simulated referral responses */

export interface SimulatedReferral {
  partner: ReferralPartner
  name: string
  landmark: string
  quote: string // what the partner "said" (Demo)
}

const NAME_POOL: Record<Trade, string[]> = {
  electrician: ['Raju', 'Sukhdev', 'Bittu'],
  plumber: ['Mohan Lal', 'Kala', 'Jeet'],
  pump_mechanic: ['Jagtar', 'Pinka', 'Lakhvir'],
  vehicle_mechanic: ['Kulwinder', 'Sonu', 'Major Singh'],
}
const LANDMARKS = ['bus stand de kol', 'gurudwara sahib de saahmne', 'school de pichhe', 'mandi de kol', 'nehar de pul kol', 'chowk wali gali']
const TRADE_WORD: Record<Trade, string> = { electrician: 'electrician', plumber: 'plumber', pump_mechanic: 'motor mistri', vehicle_mechanic: 'tractor mistri' }

/** Deterministic: Dakala + electrician → Sharma General Store recommends "Raju electrician, bus stand de kol". */
export function simulateReferral(partners: ReferralPartner[], trade: Trade, village: Village, attempt = 0): SimulatedReferral | null {
  const partner = partners.find((p) => p.village === village) ?? partners[0]
  if (!partner) return null
  const vi = ['Sanaur', 'Bahadurgarh', 'Dakala', 'Ghanaur', 'Devigarh', 'Shutrana'].indexOf(village)
  const names = NAME_POOL[trade]
  const name = village === 'Dakala' && trade === 'electrician' && attempt === 0 ? 'Raju' : names[(vi + attempt) % names.length]
  const landmark = village === 'Dakala' && attempt === 0 ? 'bus stand de kol' : LANDMARKS[(vi + attempt) % LANDMARKS.length]
  return { partner, name, landmark, quote: `${name} ${TRADE_WORD[trade]}, ${landmark}.` }
}

let demoPhoneCounter = 200
export const nextDemoPhone = () => `+91 90000 00${++demoPhoneCounter} (Demo)`

export const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
