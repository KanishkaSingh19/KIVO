import { describe, it, expect } from 'vitest'
import { gurmukhiToDevanagari } from '../speech'
import { M } from '../i18n'

describe('Punjabi read by a Hindi voice (no Punjabi voice on the device)', () => {
  it('converts Gurmukhi to Devanagari letter by letter', () => {
    expect(gurmukhiToDevanagari('ਮੋਟਰ ਖ਼ਰਾਬ ਹੈ')).toBe('मोटर ख़राब है')
    expect(gurmukhiToDevanagari('ਪੰਜਾਬ')).toBe('पंजाब') // tippi → anusvara
    expect(gurmukhiToDevanagari('ਪੱਕੀ')).toBe('पक्की') // addak doubles the next consonant
    expect(gurmukhiToDevanagari('Kivo 112 ਠੀਕ')).toBe('Kivo 112 ठीक') // Latin and digits untouched
  })
  it('every Punjabi reply is in Gurmukhi and every Hindi reply in Devanagari', () => {
    const pa = M.readback('pa-IN', 'electrician', 'Dakala') + M.askVillage('pa-IN') + M.safety('pa-IN')
    const hi = M.readback('hi-IN', 'electrician', 'Dakala') + M.askVillage('hi-IN') + M.safety('hi-IN')
    expect(pa).toMatch(/[਀-੿]/)
    expect(pa).not.toMatch(/[a-z]{4,}/i)
    expect(hi).toMatch(/[ऀ-ॿ]/)
    expect(hi).not.toMatch(/[a-z]{4,}/i)
  })
})
