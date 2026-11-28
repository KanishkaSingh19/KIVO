import type { Availability, Intent, Lang, ParseResult, Trade, Village } from './types'
import { TRADES, VILLAGES } from './types'
import {
  FUZZY_SAFE_KEYWORDS, GENERIC_MECHANIC, LANG_MARKERS, PROBLEM_WORDS, SAFETY_PATTERNS,
  TRADE_KEYWORDS, URGENT_WORDS, VEHICLE_NOUNS, VILLAGE_ALIASES,
} from './vocab'

/* ------------------------------------------------------------------ helpers */

export function normalize(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim()
}

export function tokenize(text: string): string[] {
  const n = normalize(text)
  return n ? n.split(' ') : []
}

export function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length
  if (!m) return n
  if (!n) return m
  let prev = Array.from({ length: n + 1 }, (_, i) => i)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[n]
}

const isLatin = (s: string) => /^[a-z0-9 ]+$/.test(s)

/** Replace 1-edit misspellings of safe keywords ("motar" → "motor"). */
function correctTokens(tokens: string[], corrections: string[]): string[] {
  return tokens.map((tok) => {
    if (tok.length < 5 || !isLatin(tok) || FUZZY_SAFE_KEYWORDS.includes(tok)) return tok
    for (const kw of FUZZY_SAFE_KEYWORDS) {
      if (Math.abs(kw.length - tok.length) <= 1 && levenshtein(tok, kw) === 1) {
        corrections.push(`${tok} → ${kw}`)
        return kw
      }
    }
    return tok
  })
}

function hasTerm(tokens: string[], joined: string, term: string): boolean {
  return term.includes(' ') ? ` ${joined} `.includes(` ${term} `) : tokens.includes(term)
}

/* ---------------------------------------------------------------- language */

export function detectLanguage(text: string, fallback: Lang = 'pa-IN'): Lang {
  if (/[਀-੿]/.test(text)) return 'pa-IN'
  if (/[ऀ-ॿ]/.test(text)) return 'hi-IN'
  const tokens = tokenize(text)
  const joined = tokens.join(' ')
  const score = (l: Lang) => LANG_MARKERS[l].filter((m) => hasTerm(tokens, joined, m)).length
  const scores: [Lang, number][] = (['pa-IN', 'hi-IN', 'en-IN'] as Lang[]).map((l) => [l, score(l)])
  scores.sort((a, b) => b[1] - a[1])
  if (scores[0][1] === 0 || scores[0][1] === scores[1][1]) {
    // tie: prefer the recognizer's language if it is among the leaders
    const leaders = scores.filter((s) => s[1] === scores[0][1]).map((s) => s[0])
    return leaders.includes(fallback) ? fallback : leaders[0]
  }
  return scores[0][0]
}

/* ----------------------------------------------------------------- village */

export interface VillageMatch { villages: Village[]; corrections: string[] }

export function matchVillages(text: string): VillageMatch {
  const tokens = tokenize(text)
  const grams = [...tokens, ...tokens.slice(0, -1).map((t, i) => t + tokens[i + 1])]
  const best: Partial<Record<Village, { score: number; from: string }>> = {}
  for (const v of VILLAGES) {
    for (const g of grams) {
      for (const alias of VILLAGE_ALIASES[v]) {
        let score = 0
        if (g === alias) score = 1
        else if (isLatin(g) && isLatin(alias) && g.length >= 4) {
          const d = levenshtein(g, alias)
          const s = 1 - d / Math.max(g.length, alias.length)
          if (d <= 2 && s >= 0.7) score = s
        }
        if (score > (best[v]?.score ?? 0)) best[v] = { score, from: g }
      }
    }
  }
  const ranked = (Object.entries(best) as [Village, { score: number; from: string }][])
    .filter(([, b]) => b.score > 0)
    .sort((a, b) => b[1].score - a[1].score)
  if (!ranked.length) return { villages: [], corrections: [] }
  const top = ranked[0][1].score
  // keep every candidate that is "plausible": exact mentions, or fuzzy scores close to the top
  const plausible = ranked.filter(([, b]) => b.score === 1 || top - b.score < 0.12)
  const corrections = plausible.filter(([, b]) => b.score < 1).map(([v, b]) => `${b.from} → ${v}`)
  return { villages: plausible.map(([v]) => v), corrections }
}

/* ------------------------------------------------------------------- trade */

export function scoreTrades(tokens: string[]): Record<Trade, number> {
  const joined = tokens.join(' ')
  const s = Object.fromEntries(TRADES.map((t) => [t, 0])) as Record<Trade, number>
  for (const t of TRADES) for (const [kw, w] of TRADE_KEYWORDS[t]) if (hasTerm(tokens, joined, kw)) s[t] += w
  if (GENERIC_MECHANIC.some((g) => tokens.includes(g))) { s.pump_mechanic += 1; s.vehicle_mechanic += 1 }
  return s
}

export function detectTrade(text: string): Trade | '' {
  const tokens = correctTokens(tokenize(text), [])
  const s = scoreTrades(tokens)
  const ranked = TRADES.map((t) => [t, s[t]] as const).sort((a, b) => b[1] - a[1])
  return ranked[0][1] > 0 ? ranked[0][0] : ''
}

/* ------------------------------------------------------------------ safety */

export function isSafetyRisk(text: string): boolean {
  const n = normalize(text)
  return SAFETY_PATTERNS.some((p) => p.test(n))
}

/* -------------------------------------------------------------- main parse */

const TRADE_LABEL_EN: Record<Trade, string> = {
  pump_mechanic: 'motor/pump', plumber: 'plumbing', electrician: 'electrical', vehicle_mechanic: 'vehicle',
}

export function parseRequest(text: string, recognizerLang: Lang = 'pa-IN'): ParseResult {
  const corrections: string[] = []
  const tokens = correctTokens(tokenize(text), corrections)
  const joined = tokens.join(' ')
  const language = detectLanguage(text, recognizerLang)

  const scores = scoreTrades(tokens)
  const ranked = TRADES.map((t) => [t, scores[t]] as const).sort((a, b) => b[1] - a[1])
  let service: Trade | '' = ranked[0][1] > 0 ? ranked[0][0] : ''
  // "mechanic" alone with no other cue: genuinely ambiguous → ask
  if (service && ranked[0][1] === ranked[1][1]) service = ''

  const vm = matchVillages(text)
  corrections.push(...vm.corrections)
  const village: Village | '' = vm.villages.length === 1 ? vm.villages[0] : ''

  const safety = isSafetyRisk(joined)
  const urgent = safety || URGENT_WORDS.some((w) => hasTerm(tokens, joined, w))

  // problem tags → English summary (internal, for debug + booking record)
  const tags: string[] = []
  const has = (...ws: string[]) => ws.some((w) => hasTerm(tokens, joined, w))
  if (has('motor', 'pump', 'ਮੋਟਰ', 'मोटर') && has('kharab', 'band', 'ਖਰਾਬ', 'ਬੰਦ', 'खराब', 'बंद', 'nahi')) tags.push('motor not working')
  if (has('paani', 'pani', 'water', 'ਪਾਣੀ', 'पानी') && has('nahi', 'nahin', 'not', 'ਨਹੀਂ', 'नहीं')) tags.push('no water supply')
  if (has('leak', 'leakage')) tags.push('leakage')
  if (has('light', 'bijli', 'ਲਾਈਟ', 'ਬਿਜਲੀ', 'लाइट', 'बिजली') && has('ja', 'jaandi', 'nahi', 'ਨਹੀਂ', 'नहीं')) tags.push('power keeps going')
  if (has('wiring', 'wire', 'ਵਾਇਰਿੰਗ', 'वायरिंग')) tags.push('wiring fault')
  if (has('start nahi', 'start')) tags.push('does not start')
  if (has('puncture')) tags.push('puncture')
  if (safety) tags.push('SAFETY RISK')
  const vehicleNoun = VEHICLE_NOUNS.find((n) => tokens.includes(n))

  const problem_summary = service
    ? `${TRADE_LABEL_EN[service]} problem${tags.length ? ': ' + tags.join(', ') : ''}`
    : tags.join(', ')

  const missing: ('service' | 'village')[] = []
  if (!service) missing.push('service')
  if (!village) missing.push('village')

  let confidence = 0.35
  if (service) confidence += 0.25
  if (village) confidence += vm.corrections.length ? 0.15 : 0.25
  if (PROBLEM_WORDS.some((w) => hasTerm(tokens, joined, w))) confidence += 0.1
  if (vm.villages.length > 1) confidence -= 0.1
  if (!tokens.length) confidence = 0
  confidence = Math.round(Math.min(0.97, Math.max(0, confidence)) * 100) / 100

  const intent: Intent = {
    language,
    service,
    problem_summary,
    village,
    urgency: urgent ? 'high' : 'normal',
    missing_fields: missing,
    is_safety_risk: safety,
    confidence,
  }
  return { intent, villageCandidates: vm.villages, corrections, problemTags: tags, vehicleNoun }
}

/* ------------------------------------------------------------- yes / no */

export function parseYesNo(text: string): 'yes' | 'no' | null {
  const tokens = tokenize(text)
  const joined = tokens.join(' ')
  const no = ['nahi', 'nahin', 'nai', 'na', 'no', 'nope', 'galat', 'mat', 'cancel', 'ਨਹੀਂ', 'ਨਾ', 'ਗਲਤ', 'नहीं', 'ना', 'गलत']
  const yes = ['haan', 'han', 'haanji', 'hanji', 'ha', 'ji', 'yes', 'yeah', 'ok', 'okay', 'theek', 'thik', 'sahi', 'karo', 'kar', 'book', 'confirm', 'bilkul', 'ਹਾਂ', 'ਹਾਂਜੀ', 'ਜੀ', 'ਠੀਕ', 'ਸਹੀ', 'हाँ', 'हां', 'जी', 'ठीक', 'सही']
  if (no.some((w) => hasTerm(tokens, joined, w))) return 'no'
  if (yes.some((w) => hasTerm(tokens, joined, w))) return 'yes'
  return null
}

/* --------------------------------------------------------------- numbers */

const NUMBER_WORDS: [string, number][] = [
  ['pachchi', 25], ['pachi', 25], ['pachees', 25], ['twenty five', 25], ['ਪੱਚੀ', 25], ['पच्चीस', 25],
  ['pandrah', 15], ['pandran', 15], ['pandra', 15], ['fifteen', 15], ['ਪੰਦਰਾਂ', 15], ['पंद्रह', 15],
  ['vih', 20], ['bees', 20], ['twenty', 20], ['ਵੀਹ', 20], ['बीस', 20],
  ['tih', 30], ['tees', 30], ['thirty', 30], ['ਤੀਹ', 30], ['तीस', 30],
  ['das', 10], ['dus', 10], ['ten', 10], ['ਦਸ', 10], ['दस', 10],
  ['panj', 5], ['paanch', 5], ['panch', 5], ['five', 5], ['ਪੰਜ', 5], ['पांच', 5], ['पाँच', 5],
  ['chaar', 4], ['char', 4], ['four', 4], ['ਚਾਰ', 4], ['चार', 4],
  ['tin', 3], ['teen', 3], ['three', 3], ['ਤਿੰਨ', 3], ['तीन', 3],
  ['two', 2], ['ਦੋ', 2], ['दो', 2],
  ['ik', 1], ['ikk', 1], ['ek', 1], ['one', 1], ['ਇੱਕ', 1], ['ਇਕ', 1], ['एक', 1],
]

function firstNumber(text: string): number | null {
  const d = text.match(/\d+/)
  if (d) return parseInt(d[0], 10)
  const tokens = tokenize(text)
  const joined = tokens.join(' ')
  for (const [w, n] of NUMBER_WORDS) if (hasTerm(tokens, joined, w)) return n
  return null
}

/** Voice rating: "4", "Chaar", "Bahut vadhiya" → 1..5 */
export function parseRating(text: string): number | null {
  const tokens = tokenize(text)
  const joined = tokens.join(' ')
  const phrases: [string, number][] = [
    ['bahut vadhiya', 5], ['bahut badhiya', 5], ['bahut accha', 5], ['bahut changa', 5], ['excellent', 5], ['very good', 5], ['zabardast', 5], ['ਬਹੁਤ ਵਧੀਆ', 5], ['बहुत बढ़िया', 5], ['बहुत अच्छा', 5],
    ['bahut maada', 1], ['bahut bura', 1], ['bekar', 1], ['bakwas', 1], ['very bad', 1], ['ਬਹੁਤ ਮਾੜਾ', 1], ['बहुत बुरा', 1], ['बेकार', 1],
    ['vadhiya', 4], ['badhiya', 4], ['accha', 4], ['changa', 4], ['good', 4], ['ਵਧੀਆ', 4], ['ਚੰਗਾ', 4], ['बढ़िया', 4], ['अच्छा', 4],
    ['theek', 3], ['thik', 3], ['okay', 3], ['ok', 3], ['average', 3], ['ਠੀਕ', 3], ['ठीक', 3],
    ['maada', 2], ['mada', 2], ['bura', 2], ['bad', 2], ['ਮਾੜਾ', 2], ['बुरा', 2],
  ]
  const d = text.match(/\b([1-5])\b/)
  if (d) return parseInt(d[1], 10)
  for (const [w, n] of NUMBER_WORDS) if (n <= 5 && hasTerm(tokens, joined, w)) return n
  // "do" is also a Hindi verb ("kar do") — only accept it as 2 when it stands alone
  if (/^(do|doo)( star| stars)?$/.test(joined)) return 2
  for (const [p, n] of phrases) if (hasTerm(tokens, joined, p)) return n
  return null
}

/* ------------------------------------------------- technician registration */

export interface Registration {
  name: string
  trade: Trade | ''
  village: Village | ''
  villageCandidates: Village[]
  serviceRadiusKm: number | null
}

const cap = (s: string) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase())

export function parseRegistration(text: string): Registration {
  const n = text.trim()
  let name = ''
  const m =
    n.match(/(?:mera\s+naam|mera\s+nam|mera\s+naa|my\s+name\s+is|naam)\s+(?:hai\s+)?([\p{L}]+(?:\s+(?:singh|kaur|lal|kumar|ram|ਸਿੰਘ|ਕੌਰ|सिंह|कौर))?)/iu) ||
    n.match(/(?:ਮੇਰਾ\s+ਨਾਮ|ਮੇਰਾ\s+ਨਾਂ|मेरा\s+नाम)\s+(?:ਹੈ\s+|है\s+)?([\p{L}\p{M}]+(?:\s+(?:ਸਿੰਘ|ਕੌਰ|सिंह|कौर))?)/u) ||
    n.match(/^(?:main|mai|i am|i'm)\s+([\p{L}]+)/iu)
  if (m) name = cap(m[1])
  const vm = matchVillages(n)
  const km = n.match(/(\d+)\s*(?:km|k\.m|kilo|ਕਿਲੋ|किलो)/i)
  let radius: number | null = km ? parseInt(km[1], 10) : null
  if (radius === null && /(kilo|km|ਕਿਲੋ|किलो)/i.test(n)) radius = firstNumber(n)
  return {
    name,
    trade: detectTrade(n),
    village: vm.villages.length === 1 ? vm.villages[0] : '',
    villageCandidates: vm.villages,
    serviceRadiusKm: radius,
  }
}

/* ------------------------------------------------------------ availability */

export function parseAvailability(text: string): Availability | null {
  const t = normalize(text)
  if (/(nahi|nahin|not)\s+(free|vehla|vehle|khaali|available)/.test(t)) return 'Busy'
  if (/\b(busy|bizi|vyast|byast|kamm te|kaam pe|occupied)\b|ਬਿਜ਼ੀ|ਬਿਜੀ|ਰੁੱਝ|बिज़ी|बिजी|व्यस्त/.test(t)) return 'Busy'
  if (/\b(free|vehla|vehle|vehli|khaali|khali|available|ready|aa sakda|aa sakdi)\b|ਫ੍ਰੀ|ਵਿਹਲਾ|ਵਿਹਲੇ|ਖਾਲੀ|फ्री|खाली/.test(t)) return 'Available'
  return null
}

/* ------------------------------------------------------- referral parsing */

export interface ReferralCandidate {
  name: string
  trade: Trade | ''
  landmark: string
  village: Village | ''
}

const FILLER = new Set(['haan', 'ji', 'ik', 'ek', 'hai', 'ae', 'main', 'mai', 'jaanda', 'jaandi', 'janda', 'know', 'i', 'yes', 'a', 'an', 'the', 'naam', 'da', 'ka', 'mera', 'saada'])

/** "Raju electrician, bus stand de kol." → {name: Raju, trade: electrician, landmark: "bus stand de kol"} */
export function parseReferral(text: string): ReferralCandidate {
  const raw = text.trim()
  const words = raw.split(/\s+/)
  const clean = (w: string) => normalize(w)
  let tradeIdx = -1
  for (let i = 0; i < words.length; i++) {
    const w = clean(words[i])
    if (!w) continue
    const isTradeWord = TRADES.some((t) => TRADE_KEYWORDS[t].some(([k, wt]) => wt >= 2 && k === w)) || GENERIC_MECHANIC.includes(w)
    if (isTradeWord) { tradeIdx = i; break }
  }
  const before = (tradeIdx >= 0 ? words.slice(0, tradeIdx) : words.slice(0, 2)).map(clean).filter((w) => w && !FILLER.has(w))
  const name = cap(before.slice(-2).join(' '))
  const after = tradeIdx >= 0 ? words.slice(tradeIdx + 1).join(' ') : ''
  const landmark = after.replace(/^[\s,.;:–-]+|[\s,.;:–-]+$/g, '')
  const vm = matchVillages(raw)
  return { name, trade: detectTrade(raw), landmark, village: vm.villages.length === 1 ? vm.villages[0] : '' }
}
