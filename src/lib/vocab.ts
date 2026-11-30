import type { Trade, Village } from './types'

/**
 * Domain vocabulary for Kivo. Used by the rule-based parser, and also passed as
 * contextual phrases to the speech layer (Web Speech `phrases` biasing where the
 * browser supports it, or a Wispr Flow adapter's dictionary/context if configured).
 */

// Exact spellings (Latin + Gurmukhi + Devanagari). Small Latin misspellings are
// handled by fuzzy matching in parser.ts, so they are intentionally NOT listed here.
export const VILLAGE_ALIASES: Record<Village, string[]> = {
  Sanaur: ['sanaur', 'sanour', 'ਸਨੌਰ', 'सनौर'],
  Bahadurgarh: ['bahadurgarh', 'bahadargarh', 'ਬਹਾਦਰਗੜ੍ਹ', 'बहादुरगढ़', 'बहादुरगढ'],
  Dakala: ['dakala', 'dakaala', 'ਡਕਾਲਾ', 'डकाला'],
  Ghanaur: ['ghanaur', 'ghanour', 'ਘਨੌਰ', 'घनौर'],
  Devigarh: ['devigarh', 'ਦੇਵੀਗੜ੍ਹ', 'देवीगढ़', 'देवीगढ'],
  Shutrana: ['shutrana', 'shatrana', 'ਸ਼ੁਤਰਾਣਾ', 'ਸ਼ਤਰਾਣਾ', 'शुतराणा', 'शतराणा'],
}

/** Keyword → weight per trade. Matched against whole tokens (or phrases containing a space). */
export const TRADE_KEYWORDS: Record<Trade, [string, number][]> = {
  pump_mechanic: [
    ['motor', 3], ['pump', 3], ['tubewell', 3], ['borewell', 3], ['submersible', 3], ['monoblock', 3],
    ['starter', 2], ['bore', 3], ['boring', 2], ['samarsibal', 3], ['samarsible', 3], ['capacitor', 2], ['winding', 3], ['ਬੋਰ', 3], ['ਮੋਟਰ', 3], ['ਪੰਪ', 3], ['ਟਿਊਬਵੈੱਲ', 3], ['मोटर', 3], ['पंप', 3], ['ट्यूबवेल', 3],
  ],
  plumber: [
    ['plumber', 4], ['nal', 2], ['nalka', 2], ['tap', 2], ['tonti', 2], ['toonti', 2], ['pipe', 2],
    ['leak', 2], ['leakage', 2], ['tanki', 2], ['toilet', 2], ['latrine', 2], ['flush', 2], ['tooti', 2], ['tuti', 2], ['sewer', 3], ['seevar', 3], ['naali', 2], ['nali', 2], ['drain', 2], ['geyser', 2], ['washbasin', 2], ['tapak', 2], ['tapakda', 2],
    ['paani', 1], ['pani', 1], ['water', 1],
    ['ਪਲੰਬਰ', 4], ['ਨਲਕਾ', 2], ['ਟੂਟੀ', 2], ['ਪਾਈਪ', 2], ['ਪਾਣੀ', 1], ['ਟੈਂਕੀ', 2],
    ['प्लंबर', 4], ['नल', 2], ['टोंटी', 2], ['पाइप', 2], ['पानी', 1], ['टंकी', 2],
  ],
  electrician: [
    ['electrician', 4], ['bijli', 3], ['light', 2], ['lite', 2], ['wiring', 3], ['wire', 2],
    ['switch', 2], ['fan', 2], ['pankha', 2], ['meter', 2], ['fuse', 3], ['mcb', 3], ['inverter', 2],
    ['socket', 2], ['current', 2], ['karant', 2], ['short circuit', 3],
    ['ਬਿਜਲੀ', 3], ['ਲਾਈਟ', 2], ['ਵਾਇਰਿੰਗ', 3], ['ਪੱਖਾ', 2], ['ਕਰੰਟ', 2], ['ਤਾਰ', 1],
    ['बिजली', 3], ['लाइट', 2], ['वायरिंग', 3], ['पंखा', 2], ['करंट', 2], ['तार', 1],
  ],
  vehicle_mechanic: [
    ['tractor', 4], ['car', 3], ['bike', 3], ['scooter', 3], ['scooty', 3], ['motorcycle', 4],
    ['gaddi', 3], ['gadi', 3], ['gaadi', 3], ['truck', 3], ['jeep', 3], ['puncture', 3], ['tyre', 2],
    ['tire', 2], ['engine', 2], ['clutch', 3], ['brake', 3], ['start nahi', 1],
    ['ਟਰੈਕਟਰ', 4], ['ਗੱਡੀ', 3], ['ਮੋਟਰਸਾਈਕਲ', 4], ['ਸਕੂਟਰ', 3],
    ['ट्रैक्टर', 4], ['गाड़ी', 3], ['मोटरसाइकिल', 4], ['स्कूटर', 3],
  ],
}

/** Words that point equally to pump or vehicle mechanic. */
export const GENERIC_MECHANIC = ['mechanic', 'mistri', 'ਮਕੈਨਿਕ', 'ਮਿਸਤਰੀ', 'मैकेनिक', 'मिस्त्री']

/** Keywords that are long/distinct enough to allow 1-edit fuzzy correction (e.g. "motar" → "motor"). */
export const FUZZY_SAFE_KEYWORDS = ['motor', 'pump', 'tractor', 'wiring', 'plumber', 'electrician', 'mechanic', 'bijli', 'tubewell', 'puncture']

export const VEHICLE_NOUNS = ['tractor', 'car', 'bike', 'scooter', 'scooty', 'motorcycle', 'truck', 'jeep', 'gaddi', 'gadi', 'gaadi']

/** Safety terms (section 11). "current" alone is NOT a risk ("current nahi" = power cut); "current lag…" is. */
export const SAFETY_PATTERNS: RegExp[] = [
  /\bshock\b/, /\bcurrent\s+(lag|lagg|laga|lagya|lageya)/, /\bkarant\s+(lag|lagg|laga|lagya)/,
  /\bspark/, /\bdhuaa?n?\b/, /\bdhua\b/, /\bsmoke\b/, /\baag\b/, /\bfire\b/, /\bgas\b/, /\bburning\b/,
  /ਕਰੰਟ\s*ਲੱਗ/, /ਸ਼ਾਕ/, /ਸਪਾਰਕ/, /ਧੂੰਆਂ/, /ਧੂੰਆ/, /ਅੱਗ/, /ਗੈਸ/,
  /करंट\s*लग/, /शॉक/, /स्पार्क/, /धुआं/, /धुआँ/, /आग/, /गैस/,
]

export const URGENT_WORDS = ['jaldi', 'turant', 'emergency', 'abhi', 'hune', 'foran', 'urgent', 'ਜਲਦੀ', 'ਹੁਣੇ', 'जल्दी', 'तुरंत']

export const PROBLEM_WORDS = ['kharab', 'band', 'nahi', 'nahin', 'not', 'broken', 'leak', 'ja rahi', 'ja reha', 'kharaab', 'ਖ਼ਰਾਬ', 'ਖਰਾਬ', 'ਬੰਦ', 'ਨਹੀਂ', 'खराब', 'ख़राब', 'बंद', 'नहीं']

/** Language markers for romanized speech. */
export const LANG_MARKERS = {
  'pa-IN': ['saadi', 'sadi', 'saada', 'tuhadi', 'tuhada', 'reha', 'rahi ae', 'vich', 'chahida', 'chaida', 'haan', 'hun', 'kol', 'ton', 'nu', 'ae', 'gayi', 'karde', 'sakde', 'jaanda', 'pind', 'vadhiya', 'mainu', 'ohna'],
  'hi-IN': ['hamara', 'hamari', 'mera', 'meri', 'raha', 'rahi', 'hai', 'hain', 'mein', 'chahiye', 'se', 'ka', 'ki', 'ko', 'gaya', 'paas', 'gaon', 'kya', 'aap', 'bahut', 'accha'],
  'en-IN': ['my', 'is', 'not', 'working', 'need', 'the', 'water', 'please', 'in', 'from', 'broken', 'coming', 'help', 'want', 'near'],
} as const

/** Flat list of domain phrases for speech-recognizer biasing / Wispr Flow context. */
export function contextualVocabulary(): string[] {
  const words = new Set<string>()
  Object.entries(VILLAGE_ALIASES).forEach(([v, a]) => { words.add(v); a.forEach((x) => words.add(x)) })
  Object.values(TRADE_KEYWORDS).forEach((list) => list.forEach(([w]) => words.add(w)))
  GENERIC_MECHANIC.forEach((w) => words.add(w))
  ;['Kivo', 'kharab', 'paani nahi aa reha', 'light baar baar ja rahi hai', 'current lag gaya', 'bus stand de kol', 'sarpanch'].forEach((w) => words.add(w))
  return [...words]
}
