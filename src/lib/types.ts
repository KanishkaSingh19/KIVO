export type Lang = 'pa-IN' | 'hi-IN' | 'en-IN'

export const VILLAGES = ['Sanaur', 'Bahadurgarh', 'Dakala', 'Ghanaur', 'Devigarh', 'Shutrana'] as const
export type Village = (typeof VILLAGES)[number]

export const TRADES = ['plumber', 'electrician', 'pump_mechanic', 'vehicle_mechanic'] as const
export type Trade = (typeof TRADES)[number]

export type Verification = 'Self-registered' | 'Community-referred' | 'Phone-verified'
export type Availability = 'Available' | 'Busy'

export interface ReferralSource {
  partnerId: string
  partnerName: string
  partnerVillage: Village
  note: string // what the partner said, e.g. "Raju electrician, bus stand de kol"
}

export interface Provider {
  id: string
  name: string
  trade: Trade
  village: Village
  serviceRadiusKm: number
  phone: string // fictional demo numbers only
  visitCharge: number
  availability: Availability
  rating: number
  ratingCount: number
  verification: Verification
  referralSource?: ReferralSource
  consentAt?: string // ISO timestamp when the technician consented to be listed
  /** Trust record, built from real bookings (section 8). Missing = 0. */
  jobsDone?: number
  noShows?: number
  complaints?: number
  verifiedAt?: string // when the phone number was confirmed
  landmark?: string
  createdAt: string
}

export interface ReferralPartner {
  id: string
  name: string
  kind: 'shopkeeper' | 'sarpanch'
  village: Village
}

export type BookingStatus = 'Booked' | 'On the way' | 'Arrived' | 'Done'
export const BOOKING_STATUSES: BookingStatus[] = ['Booked', 'On the way', 'Arrived', 'Done']

export interface Booking {
  id: string
  providerId: string
  village: Village
  trade: Trade
  problemSummary: string
  distanceKm: number
  etaMin: number
  status: BookingStatus
  createdAt: string
  householdConfirmedAt: string
  technicianAcceptedAt: string
  rating?: number
  /** What the household reported, if anything went wrong. */
  issue?: 'no-show' | 'complaint'
}

/**
 * Shared requests: how the three roles talk to each other. They live in the store, which is
 * synced across browser tabs, so a household request shows up live on the Mistri and Referral tabs.
 */
export interface JobRequest {
  id: string
  kind: 'job' // household → a registered technician
  providerId: string
  trade: Trade
  village: Village
  problemSummary: string
  distanceKm: number
  createdAt: string
  status: 'pending' | 'accepted' | 'declined' | 'cancelled'
  /** Made with no network: saved on the phone and sent when the connection returns. */
  queued?: boolean
}

export interface ReferralRequest {
  id: string
  kind: 'referral' // household → referral partners → recommended technician's consent
  trade: Trade
  village: Village
  problemSummary: string
  createdAt: string
  status: 'open' | 'recommended' | 'joined' | 'refused' | 'cancelled'
  partnerId?: string
  candidateName?: string
  landmark?: string
  quote?: string
  jobConsent?: boolean
  shareConsent?: boolean
  providerId?: string
  /** Made with no network: saved on the phone and sent when the connection returns. */
  queued?: boolean
}

export type KivoRequest = JobRequest | ReferralRequest

/** Exact JSON shape an LLM intent parser must return (section 12). */
export interface Intent {
  language: Lang | ''
  service: Trade | ''
  problem_summary: string
  village: Village | ''
  urgency: 'high' | 'normal' | ''
  missing_fields: ('service' | 'village')[]
  is_safety_risk: boolean
  confidence: number
}

/** Parser output = the strict Intent plus app-side diagnostics (never sent to/from an LLM). */
export interface ParseResult {
  intent: Intent
  villageCandidates: Village[] // >1 means ambiguous — must ask the user
  corrections: string[] // e.g. "Sanor → Sanaur"
  problemTags: string[]
  vehicleNoun?: string
}

export interface DebugEvent {
  t: string
  msg: string
}
