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
}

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
