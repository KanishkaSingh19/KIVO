import { describe, it, expect } from 'vitest'
import { parseRequest } from '../parser'

/** Natural, mixed Punjabi / Hindi / English requests, including Gurmukhi, Devanagari and misspelled villages. */
const cases: [string, string, string][] = [
  ['Saadi motor band ho gayi, paani nahi aa reha, Sanaur vich mechanic chahida', 'pump_mechanic', 'Sanaur'],
  ['Tubewell di motor nahi chal rahi Dakala', 'pump_mechanic', 'Dakala'],
  ['submersible pump kharab ho gaya ghanaur mein', 'pump_mechanic', 'Ghanaur'],
  ['mere khet wala bore chalda nahi, Shutrana', 'pump_mechanic', 'Shutrana'],
  ['starter jal gaya motor da, Devigarh', 'pump_mechanic', 'Devigarh'],
  ['Light baar baar ja rahi hai, wiring kharab hai, Dakala se', 'electrician', 'Dakala'],
  ['ghar di bijli chali gayi, fuse ud gaya, Bahadurgarh', 'electrician', 'Bahadurgarh'],
  ['pankha nahi chal reha te switch board ch spark aaunda', 'electrician', ''],
  ['MCB trip ho rahi hai baar baar Sanaur', 'electrician', 'Sanaur'],
  ['inverter kam nahi kar reha Ghanaur', 'electrician', 'Ghanaur'],
  ['nalka leak kar reha hai Devigarh', 'plumber', 'Devigarh'],
  ['tanki overflow ho rahi, pipe phat gayi, Sanaur', 'plumber', 'Sanaur'],
  ['bathroom di tooti kharab hai Dakala vich', 'plumber', 'Dakala'],
  ['sewer block ho gaya Shutrana', 'plumber', 'Shutrana'],
  ['tractor start nahi ho reha Bahadurgarh', 'vehicle_mechanic', 'Bahadurgarh'],
  ['bike puncture ho gayi Sanaur', 'vehicle_mechanic', 'Sanaur'],
  ['meri gaddi da engine garam ho reha, Ghanaur', 'vehicle_mechanic', 'Ghanaur'],
  ['scooty di battery down hai Devigarh', 'vehicle_mechanic', 'Devigarh'],
  ['ਸਾਡੀ ਮੋਟਰ ਬੰਦ ਹੋ ਗਈ ਸਨੌਰ', 'pump_mechanic', 'Sanaur'],
  ['ਬਿਜਲੀ ਦੀ ਤਾਰ ਸੜ ਗਈ ਡਕਾਲਾ', 'electrician', 'Dakala'],
  ['मेरी मोटर खराब है घनौर', 'pump_mechanic', 'Ghanaur'],
  ['nal se paani tapak raha hai Sanaur', 'plumber', 'Sanaur'],
  ['my water pump stopped working in Sanaur', 'pump_mechanic', 'Sanaur'],
  ['need an electrician in Dakala, the wiring is sparking', 'electrician', 'Dakala'],
  ['the tap is leaking in Devigarh', 'plumber', 'Devigarh'],
  ['Sanour ch motor mistri chahida', 'pump_mechanic', 'Sanaur'],
  ['Bahadargarh vich plumber chahida', 'plumber', 'Bahadurgarh'],
  ['Shatrana vich tractor mistri', 'vehicle_mechanic', 'Shutrana'],
]
describe('natural speech', () => {
  it.each(cases)('%s', (text, service, village) => {
    const i = parseRequest(text).intent
    expect(i.service).toBe(service)
    expect(i.village).toBe(village)
  })
})
