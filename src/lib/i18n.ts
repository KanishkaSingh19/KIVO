import type { Lang, Trade, Village } from './types'

type L3 = { pa: string; hi: string; en: string }
const pick = (lang: Lang, m: L3) => (lang === 'pa-IN' ? m.pa : lang === 'hi-IN' ? m.hi : m.en)

export const LANG_LABEL: Record<Lang, string> = { 'pa-IN': 'ਪੰਜਾਬੀ', 'hi-IN': 'हिंदी', 'en-IN': 'English' }

export const TRADE_NAME: Record<Trade, string> = {
  pump_mechanic: 'Pump Mechanic', electrician: 'Electrician', plumber: 'Plumber', vehicle_mechanic: 'Vehicle Mechanic',
}
export const TRADE_ICON: Record<Trade, string> = { plumber: '🚰', electrician: '⚡', pump_mechanic: '⚙️', vehicle_mechanic: '🚜' }

/** Village names in each script, so Punjabi/Hindi voices pronounce them properly. */
const VILLAGE_NAME: Record<Village, { pa: string; hi: string }> = {
  Sanaur: { pa: 'ਸਨੌਰ', hi: 'सनौर' },
  Bahadurgarh: { pa: 'ਬਹਾਦਰਗੜ੍ਹ', hi: 'बहादुरगढ़' },
  Dakala: { pa: 'ਡਕਾਲਾ', hi: 'डकाला' },
  Ghanaur: { pa: 'ਘਨੌਰ', hi: 'घनौर' },
  Devigarh: { pa: 'ਦੇਵੀਗੜ੍ਹ', hi: 'देवीगढ़' },
  Shutrana: { pa: 'ਸ਼ੁਤਰਾਣਾ', hi: 'शुतराणा' },
}
export const villageName = (l: Lang, v: Village) => (l === 'en-IN' ? v : VILLAGE_NAME[v]?.[l === 'pa-IN' ? 'pa' : 'hi'] ?? v)

const tradeWord = (lang: Lang, t: Trade) =>
  pick(lang, ({
    pump_mechanic: { pa: 'ਮੋਟਰ ਮਕੈਨਿਕ', hi: 'मोटर मैकेनिक', en: 'pump mechanic' },
    electrician: { pa: 'ਇਲੈਕਟ੍ਰੀਸ਼ਨ', hi: 'इलेक्ट्रीशियन', en: 'electrician' },
    plumber: { pa: 'ਪਲੰਬਰ', hi: 'प्लंबर', en: 'plumber' },
    vehicle_mechanic: { pa: 'ਮਕੈਨਿਕ', hi: 'मैकेनिक', en: 'mechanic' },
  } as Record<Trade, L3>)[t])

const VEHICLE: Record<string, { pa: string; hi: string; fem: boolean }> = {
  gaddi: { pa: 'ਗੱਡੀ', hi: 'गाड़ी', fem: true }, gadi: { pa: 'ਗੱਡੀ', hi: 'गाड़ी', fem: true }, gaadi: { pa: 'ਗੱਡੀ', hi: 'गाड़ी', fem: true },
  car: { pa: 'ਕਾਰ', hi: 'कार', fem: true }, bike: { pa: 'ਬਾਈਕ', hi: 'बाइक', fem: true }, scooty: { pa: 'ਸਕੂਟੀ', hi: 'स्कूटी', fem: true },
  tractor: { pa: 'ਟਰੈਕਟਰ', hi: 'ट्रैक्टर', fem: false }, scooter: { pa: 'ਸਕੂਟਰ', hi: 'स्कूटर', fem: false },
  motorcycle: { pa: 'ਮੋਟਰਸਾਈਕਲ', hi: 'मोटरसाइकिल', fem: false }, truck: { pa: 'ਟਰੱਕ', hi: 'ट्रक', fem: false }, jeep: { pa: 'ਜੀਪ', hi: 'जीप', fem: true },
}

function problemPhrase(lang: Lang, t: Trade, vehicleNoun?: string): string {
  switch (t) {
    case 'pump_mechanic': return pick(lang, { pa: 'ਤੁਹਾਡੀ ਮੋਟਰ ਖ਼ਰਾਬ ਹੈ', hi: 'आपकी मोटर ख़राब है', en: 'Your motor is not working' })
    case 'electrician': return pick(lang, { pa: 'ਤੁਹਾਡੇ ਘਰ ਬਿਜਲੀ ਦੀ ਸਮੱਸਿਆ ਹੈ', hi: 'आपके घर बिजली की समस्या है', en: 'You have an electrical problem' })
    case 'plumber': return pick(lang, { pa: 'ਤੁਹਾਡੇ ਘਰ ਪਾਣੀ ਦੀ ਸਮੱਸਿਆ ਹੈ', hi: 'आपके घर पानी की समस्या है', en: 'You have a water / plumbing problem' })
    case 'vehicle_mechanic': {
      const v = VEHICLE[vehicleNoun ?? 'gaddi'] ?? VEHICLE.gaddi
      return pick(lang, {
        pa: `ਤੁਹਾਡ${v.fem ? 'ੀ' : 'ਾ'} ${v.pa} ਖ਼ਰਾਬ ਹੈ`,
        hi: `आप${v.fem ? 'की' : 'का'} ${v.hi} ख़राब है`,
        en: `Your ${vehicleNoun ?? 'vehicle'} needs repair`,
      })
    }
  }
}

const STATUS_NAME: Record<string, L3> = {
  Booked: { pa: 'ਬੁੱਕ ਹੋ ਗਿਆ', hi: 'बुक हो गया', en: 'Booked' },
  'On the way': { pa: 'ਰਸਤੇ ਵਿੱਚ', hi: 'रास्ते में', en: 'On the way' },
  Arrived: { pa: 'ਪਹੁੰਚ ਗਏ', hi: 'पहुँच गए', en: 'Arrived' },
  Done: { pa: 'ਕੰਮ ਪੂਰਾ', hi: 'काम पूरा', en: 'Done' },
}

export const M = {
  tagline: (_l: Lang) => 'Just Say What You Need', // brand line, same in every language
  micPrompt: (l: Lang) => pick(l, { pa: 'ਬੋਲੋ – ਕੀ ਸਮੱਸਿਆ ਹੈ?', hi: 'बोलिए – क्या समस्या है?', en: "Speak – what's the problem?" }),
  listening: (l: Lang) => pick(l, { pa: 'ਸੁਣ ਰਹੀ ਹਾਂ…', hi: 'सुन रही हूँ…', en: 'Listening…' }),
  tapStop: (l: Lang) => pick(l, { pa: 'ਰੋਕਣ ਲਈ ਦਬਾਓ', hi: 'रोकने के लिए दबाइए', en: 'Tap to stop' }),
  orTap: (l: Lang) => pick(l, { pa: 'ਜਾਂ ਬਟਨ ਦਬਾਓ', hi: 'या बटन दबाइए', en: 'Or tap a button' }),
  yes: (l: Lang) => pick(l, { pa: 'ਹਾਂ', hi: 'हाँ', en: 'Yes' }),
  no: (l: Lang) => pick(l, { pa: 'ਨਹੀਂ', hi: 'नहीं', en: 'No' }),
  readback: (l: Lang, t: Trade, v: Village, noun?: string) =>
    pick(l, {
      pa: `${problemPhrase(l, t, noun)}, ${villageName(l, v)} ਵਿੱਚ ${tradeWord(l, t)} ਚਾਹੀਦਾ ਹੈ। ਠੀਕ ਹੈ?`,
      hi: `${problemPhrase(l, t, noun)}, ${villageName(l, v)} में ${tradeWord(l, t)} चाहिए। ठीक है?`,
      en: `${problemPhrase(l, t, noun)}. You need a ${tradeWord(l, t)} in ${v}. Is that right?`,
    }),
  askService: (l: Lang) => pick(l, { pa: 'ਕੀ ਕੰਮ ਹੈ? ਬੋਲੋ ਜਾਂ ਬਟਨ ਦਬਾਓ।', hi: 'क्या काम है? बोलिए या बटन दबाइए।', en: 'What do you need? Speak or tap.' }),
  askVillage: (l: Lang) => pick(l, { pa: 'ਕਿਹੜੇ ਪਿੰਡ ਵਿੱਚ?', hi: 'कौन से गाँव में?', en: 'Which village?' }),
  chooseVillage: (l: Lang, vs: Village[]) => vs.map((v) => villageName(l, v)).join(pick(l, { pa: ' ਜਾਂ ', hi: ' या ', en: ' or ' })) + '?',
  retryRequest: (l: Lang) => pick(l, { pa: 'ਠੀਕ ਹੈ, ਫਿਰ ਤੋਂ ਦੱਸੋ – ਕੀ ਸਮੱਸਿਆ ਹੈ?', hi: 'ठीक है, फिर से बताइए – क्या समस्या है?', en: 'Okay, please tell me again – what is the problem?' }),
  searching: (l: Lang) => pick(l, { pa: 'ਨੇੜੇ ਦੇ ਮਿਸਤਰੀ ਲੱਭ ਰਹੀ ਹਾਂ…', hi: 'पास के मिस्त्री ढूँढ रही हूँ…', en: 'Finding technicians nearby…' }),
  found: (l: Lang, name: string, km: number, eta: number, c: number) =>
    pick(l, {
      pa: `${name} ਮਿਲ ਗਏ। ${km} ਕਿਲੋਮੀਟਰ ਦੂਰ ਹਨ, ${eta} ਮਿੰਟ ਵਿੱਚ ਆ ਸਕਦੇ ਹਨ। ਆਉਣ ਦੇ ${c} ਰੁਪਏ। ਬੁੱਕ ਕਰਾਂ?`,
      hi: `${name} मिल गए। ${km} किलोमीटर दूर हैं, ${eta} मिनट में आ सकते हैं। आने के ${c} रुपये। बुक करूँ?`,
      en: `Found ${name}, ${km} km away, can arrive in ${eta} minutes. Visit ₹${c}. Book?`,
    }),
  statusName: (l: Lang, s: string) => (STATUS_NAME[s] ? pick(l, STATUS_NAME[s]) : s),
  jobStatusSet: (l: Lang, s: string) => pick(l, { pa: `ਠੀਕ ਹੈ, ਘਰ ਵਾਲਿਆਂ ਨੂੰ ਦੱਸ ਦਿੱਤਾ: ${STATUS_NAME[s]?.pa ?? s}।`, hi: `ठीक है, घर वालों को बता दिया: ${STATUS_NAME[s]?.hi ?? s}।`, en: `Done. The household now sees: ${s}.` }),
  otpSent: (l: Lang) => pick(l, { pa: 'ਤੁਹਾਡੇ ਫ਼ੋਨ ਤੇ ਕੋਡ ਭੇਜਿਆ ਹੈ। ਉਹ ਕੋਡ ਲਿਖੋ।', hi: 'आपके फ़ोन पर कोड भेजा है। वह कोड लिखिए।', en: 'We sent a code to your phone. Enter it here.' }),
  otpWrong: (l: Lang) => pick(l, { pa: 'ਕੋਡ ਗ਼ਲਤ ਹੈ। ਦੁਬਾਰਾ ਲਿਖੋ।', hi: 'कोड ग़लत है। दोबारा लिखिए।', en: 'That code is wrong. Please try again.' }),
  otpOk: (l: Lang) => pick(l, { pa: 'ਤੁਹਾਡਾ ਫ਼ੋਨ ਵੈਰੀਫ਼ਾਈ ਹੋ ਗਿਆ।', hi: 'आपका फ़ोन वेरिफ़ाई हो गया।', en: 'Your phone is verified.' }),
  savedOffline: (l: Lang) => pick(l, { pa: 'ਨੈੱਟਵਰਕ ਨਹੀਂ ਹੈ। ਤੁਹਾਡੀ ਬੇਨਤੀ ਫ਼ੋਨ ਤੇ ਸੇਵ ਹੋ ਗਈ, ਨੈੱਟਵਰਕ ਆਉਂਦੇ ਹੀ ਭੇਜ ਦੇਵਾਂਗੇ।', hi: 'नेटवर्क नहीं है। आपकी रिक्वेस्ट फ़ोन पर सेव हो गई, नेटवर्क आते ही भेज देंगे।', en: 'No network. Your request is saved on this phone and will be sent as soon as the network is back.' }),
  sentNow: (l: Lang) => pick(l, { pa: 'ਨੈੱਟਵਰਕ ਆ ਗਿਆ। ਤੁਹਾਡੀ ਬੇਨਤੀ ਭੇਜ ਦਿੱਤੀ ਹੈ।', hi: 'नेटवर्क आ गया। आपकी रिक्वेस्ट भेज दी गई है।', en: 'Network is back. Your request has been sent.' }),
  askingLocals: (l: Lang) => pick(l, { pa: 'ਕੀਵੋ ਨੇੜੇ ਦੇ ਦੁਕਾਨਦਾਰ ਅਤੇ ਸਰਪੰਚ ਤੋਂ ਪੁੱਛ ਰਿਹਾ ਹੈ। ਜਵਾਬ ਆਉਂਦੇ ਹੀ ਦੱਸਾਂਗੇ।', hi: 'कीवो पास के दुकानदार और सरपंच से पूछ रहा है। जवाब आते ही बताएँगे।', en: 'Kivo is asking trusted shopkeepers and the sarpanch nearby. We will tell you as soon as someone replies.' }),
  reported: (l: Lang) => pick(l, { pa: 'ਤੁਹਾਡੀ ਸ਼ਿਕਾਇਤ ਸੇਵ ਹੋ ਗਈ। ਕੀਵੋ ਇਸ ਨੂੰ ਵੇਖੇਗਾ।', hi: 'आपकी शिकायत सेव हो गई। कीवो इसे देखेगा।', en: 'Your report is saved. Kivo will look into it.' }),
  waitingFor: (l: Lang, n: string) => pick(l, { pa: `${n} ਦੇ ਜਵਾਬ ਦੀ ਉਡੀਕ…`, hi: `${n} के जवाब का इंतज़ार…`, en: `Waiting for ${n} to answer…` }),
  sending: (l: Lang, n: string) => pick(l, { pa: `${n} ਨੂੰ ਬੇਨਤੀ ਭੇਜ ਰਹੀ ਹਾਂ।`, hi: `${n} को रिक्वेस्ट भेज रही हूँ।`, en: `Sending the request to ${n}.` }),
  accepted: (l: Lang, n: string) => pick(l, { pa: `${n} ਨੇ ਬੇਨਤੀ ਮੰਨ ਲਈ ਹੈ। ਬੁਕਿੰਗ ਪੱਕੀ ਕਰਾਂ?`, hi: `${n} ने रिक्वेस्ट मान ली है। बुकिंग पक्की करूँ?`, en: `${n} accepted the request. Confirm the booking?` }),
  techDeclined: (l: Lang, n: string) => pick(l, { pa: `${n} ਹੁਣ ਨਹੀਂ ਆ ਸਕਦੇ। ਕੋਈ ਹੋਰ ਲੱਭੀਏ?`, hi: `${n} अभी नहीं आ सकते। किसी और को ढूँढें?`, en: `${n} can't come now. Find someone else?` }),
  booked: (l: Lang, n: string, eta: number) => pick(l, { pa: `ਬੁਕਿੰਗ ਪੱਕੀ! ${n} ਲਗਭਗ ${eta} ਮਿੰਟ ਵਿੱਚ ਆ ਰਹੇ ਹਨ।`, hi: `बुकिंग पक्की! ${n} लगभग ${eta} मिनट में आ रहे हैं।`, en: `Booked! ${n} will arrive in about ${eta} minutes.` }),
  status: (l: Lang, s: string, n: string) =>
    ({
      'On the way': pick(l, { pa: `${n} ਰਸਤੇ ਵਿੱਚ ਹਨ।`, hi: `${n} रास्ते में हैं।`, en: `${n} is on the way.` }),
      Arrived: pick(l, { pa: `${n} ਪਹੁੰਚ ਗਏ ਹਨ।`, hi: `${n} पहुँच गए हैं।`, en: `${n} has arrived.` }),
      Done: pick(l, { pa: 'ਕੰਮ ਹੋ ਗਿਆ? ਇੱਕ ਤੋਂ ਪੰਜ ਤੱਕ ਰੇਟਿੰਗ ਦਿਓ।', hi: 'काम हो गया? एक से पाँच तक रेटिंग दीजिए।', en: 'Is the work done? Rate from 1 to 5.' }),
    })[s] ?? '',
  thanks: (l: Lang, r: number) => pick(l, { pa: `ਧੰਨਵਾਦ! ਤੁਸੀਂ ${r} ਰੇਟਿੰਗ ਦਿੱਤੀ।`, hi: `धन्यवाद! आपने ${r} रेटिंग दी।`, en: `Thank you! You gave ${r} stars.` }),
  ratingRetry: (l: Lang) => pick(l, { pa: 'ਇੱਕ ਤੋਂ ਪੰਜ ਵਿੱਚ ਨੰਬਰ ਬੋਲੋ, ਜਾਂ ਤਾਰਾ ਦਬਾਓ।', hi: 'एक से पाँच में नंबर बोलिए, या तारा दबाइए।', en: 'Say a number from 1 to 5, or tap a star.' }),
  noBooking: (l: Lang) => pick(l, { pa: 'ਠੀਕ ਹੈ, ਕੋਈ ਬੁਕਿੰਗ ਨਹੀਂ ਕੀਤੀ।', hi: 'ठीक है, कोई बुकिंग नहीं की।', en: 'Okay, no booking was made.' }),
  noneListed: (l: Lang, v: Village, t: Trade) =>
    pick(l, {
      pa: `${villageName(l, v)} ਵਿੱਚ ਹਾਲੇ ਕੋਈ ${tradeWord(l, t)} ਨਹੀਂ ਮਿਲਿਆ। ਮੈਂ ਨੇੜੇ ਦੇ ਭਰੋਸੇਮੰਦ ਲੋਕਾਂ ਤੋਂ ਪੁੱਛਦੀ ਹਾਂ।`,
      hi: `${villageName(l, v)} में अभी कोई ${tradeWord(l, t)} नहीं मिला। मैं पास के भरोसेमंद लोगों से पूछती हूँ।`,
      en: `No ${tradeWord(l, t)} is listed in ${v} yet. I'm asking trusted locals nearby.`,
    }),
  partnerSaid: (l: Lang, p: string, q: string) => pick(l, { pa: `${p} ਨੇ ਦੱਸਿਆ: ${q}`, hi: `${p} ने बताया: ${q}`, en: `${p} says: ${q}` }),
  callingTech: (l: Lang, n: string) => pick(l, { pa: `ਮੈਂ ${n} ਨੂੰ ਪੁੱਛ ਰਹੀ ਹਾਂ। ਉਨ੍ਹਾਂ ਦੀ ਮਰਜ਼ੀ ਤੋਂ ਬਿਨਾਂ ਕੁਝ ਨਹੀਂ ਜੋੜਿਆ ਜਾਵੇਗਾ।`, hi: `मैं ${n} से पूछ रही हूँ। उनकी मर्ज़ी के बिना कुछ नहीं जोड़ा जाएगा।`, en: `I'm asking ${n}. Nothing is added without their consent.` }),
  q1: (l: Lang) => pick(l, { pa: 'ਕੀ ਤੁਸੀਂ ਇਹ ਕੰਮ ਲੈ ਸਕਦੇ ਹੋ?', hi: 'क्या आप यह काम ले सकते हैं?', en: 'Can you take this job?' }),
  q2: (l: Lang) => pick(l, { pa: 'ਕੀ ਅਸੀਂ ਤੁਹਾਡਾ ਨੰਬਰ ਕੀਵੋ ਤੇ ਸਾਂਝਾ ਕਰ ਸਕਦੇ ਹਾਂ?', hi: 'क्या हम आपका नंबर कीवो पर साझा कर सकते हैं?', en: 'May we share your number on Kivo?' }),
  added: (l: Lang, n: string) => pick(l, { pa: `${n} ਹੁਣ ਕੀਵੋ ਤੇ ਹਨ। ਅਗਲੇ ਘਰ ਵੀ ਉਨ੍ਹਾਂ ਨੂੰ ਸਿੱਧਾ ਲੱਭ ਸਕਣਗੇ।`, hi: `${n} अब कीवो पर हैं। अगले घर भी उन्हें सीधे ढूँढ सकेंगे।`, en: `${n} is now on Kivo. Future households can find them directly.` }),
  refused: (l: Lang, n: string) => pick(l, { pa: `${n} ਨੇ ਹਾਂ ਨਹੀਂ ਕੀਤੀ। ਉਨ੍ਹਾਂ ਨੂੰ ਕੀਵੋ ਤੇ ਨਹੀਂ ਜੋੜਿਆ।`, hi: `${n} ने हाँ नहीं कहा। उन्हें कीवो पर नहीं जोड़ा गया।`, en: `${n} did not agree. They were NOT added to Kivo.` }),
  noReferral: (l: Lang) => pick(l, { pa: 'ਹਾਲੇ ਕੋਈ ਜਵਾਬ ਨਹੀਂ ਮਿਲਿਆ। ਥੋੜ੍ਹੀ ਦੇਰ ਬਾਅਦ ਫਿਰ ਕੋਸ਼ਿਸ਼ ਕਰਾਂਗੇ।', hi: 'अभी कोई जवाब नहीं मिला। थोड़ी देर बाद फिर कोशिश करेंगे।', en: 'No reply yet. We will try again shortly.' }),
  notUnderstood: (l: Lang) => pick(l, { pa: 'ਮਾਫ਼ ਕਰਨਾ, ਸਮਝ ਨਹੀਂ ਆਇਆ। ਫਿਰ ਤੋਂ ਬੋਲੋ।', hi: 'माफ़ कीजिए, समझ नहीं आया। फिर से बोलिए।', en: "Sorry, I didn't catch that. Please say it again." }),
  offerSwitch: (l: Lang) => pick(l, { pa: 'ਕਿਸੇ ਹੋਰ ਭਾਸ਼ਾ ਵਿੱਚ ਬੋਲਣਾ ਹੈ? ਜਾਂ ਬਟਨ ਦਬਾਓ।', hi: 'किसी और भाषा में बोलना है? या बटन दबाइए।', en: 'Try another language? Or tap a button.' }),
  tapOnly: (l: Lang) => pick(l, { pa: 'ਮਾਈਕ ਨਹੀਂ ਚੱਲ ਰਿਹਾ – ਬਟਨ ਨਾਲ ਚਲਾਓ', hi: 'माइक नहीं चल रहा – बटन से चलाइए', en: 'Mic unavailable – use the buttons' }),
  netError: (l: Lang) => pick(l, { pa: 'ਇੰਟਰਨੈੱਟ ਦੀ ਦਿੱਕਤ – ਬਟਨ ਨਾਲ ਚਲਾਓ', hi: 'इंटरनेट की दिक्कत – बटन से चलाइए', en: 'Network problem – use the buttons' }),
  safety: (l: Lang) =>
    pick(l, {
      pa: 'ਉਸ ਥਾਂ ਤੋਂ ਦੂਰ ਹੋ ਜਾਓ। ਤਾਰਾਂ ਜਾਂ ਬਿਜਲੀ ਦੇ ਸਮਾਨ ਨੂੰ ਹੱਥ ਨਾ ਲਾਓ। ਗੈਸ ਲੀਕ ਹੋਵੇ ਤਾਂ ਕੋਈ ਸਵਿੱਚ ਨਾ ਚਲਾਓ। ਐਮਰਜੈਂਸੀ ਵਿੱਚ ਇੱਕ ਸੌ ਬਾਰਾਂ ਤੇ ਫ਼ੋਨ ਕਰੋ।',
      hi: 'उस जगह से दूर हो जाइए। तारों या बिजली के सामान को हाथ न लगाइए। गैस लीक हो तो कोई स्विच न चलाइए। इमरजेंसी में एक सौ बारह पर फ़ोन कीजिए।',
      en: 'Move away from that place. Do not touch wires or electrical equipment. If gas is leaking, do not operate any switch. In an emergency call 112.',
    }),
  safeAck: (l: Lang) => pick(l, { pa: 'ਮੈਂ ਸੁਰੱਖਿਅਤ ਹਾਂ – ਅੱਗੇ ਚੱਲੋ', hi: 'मैं सुरक्षित हूँ – आगे चलें', en: "I'm safe – continue" }),
  findAnother: (l: Lang) => pick(l, { pa: 'ਹੋਰ ਲੱਭੋ', hi: 'और ढूँढो', en: 'Find another' }),
  book: (l: Lang) => pick(l, { pa: 'ਬੁੱਕ ਕਰੋ', hi: 'बुक करो', en: 'Book' }),
  startOver: (l: Lang) => pick(l, { pa: 'ਨਵਾਂ ਕੰਮ', hi: 'नया काम', en: 'New request' }),
  /* technician */
  regPrompt: (l: Lang) => pick(l, { pa: 'ਆਪਣਾ ਨਾਮ, ਕੰਮ, ਪਿੰਡ ਅਤੇ ਕਿੰਨੇ ਕਿਲੋਮੀਟਰ ਤੱਕ ਜਾਂਦੇ ਹੋ – ਬੋਲੋ', hi: 'अपना नाम, काम, गाँव और कितने किलोमीटर तक जाते हैं – बोलिए', en: 'Say your name, trade, village and service distance' }),
  regReadback: (l: Lang, n: string, t: Trade, v: Village, km: number) =>
    pick(l, {
      pa: `${n} ਜੀ, ਤੁਸੀਂ ${villageName(l, v)} ਦੇ ${tradeWord(l, t)} ਹੋ ਅਤੇ ${km} ਕਿਲੋਮੀਟਰ ਤੱਕ ਕੰਮ ਕਰਦੇ ਹੋ। ਠੀਕ ਹੈ?`,
      hi: `${n} जी, आप ${villageName(l, v)} के ${tradeWord(l, t)} हैं और ${km} किलोमीटर तक काम करते हैं। ठीक है?`,
      en: `${n}, you are a ${tradeWord(l, t)} in ${v} serving up to ${km} km. Is that right?`,
    }),
  regSaved: (l: Lang, n: string) => pick(l, { pa: `${n} ਜੀ, ਤੁਹਾਡੀ ਪ੍ਰੋਫ਼ਾਈਲ ਸੇਵ ਹੋ ਗਈ।`, hi: `${n} जी, आपकी प्रोफ़ाइल सेव हो गई।`, en: `${n}, your profile is saved.` }),
  availPrompt: (l: Lang) => pick(l, { pa: '"ਹੁਣ ਵਿਹਲਾ ਹਾਂ" ਜਾਂ "ਅੱਜ ਬਿਜ਼ੀ ਹਾਂ" ਬੋਲੋ', hi: '"अभी फ़्री हूँ" या "आज बिज़ी हूँ" बोलिए', en: 'Say "I\'m free now" or "Busy today"' }),
  availSet: (l: Lang, a: 'Available' | 'Busy') =>
    a === 'Available' ? pick(l, { pa: 'ਠੀਕ ਹੈ, ਤੁਸੀਂ ਹੁਣ ਵਿਹਲੇ ਹੋ।', hi: 'ठीक है, आप अभी फ़्री हैं।', en: 'Okay, you are now Available.' }) : pick(l, { pa: 'ਠੀਕ ਹੈ, ਤੁਸੀਂ ਅੱਜ ਬਿਜ਼ੀ ਹੋ।', hi: 'ठीक है, आप आज बिज़ी हैं।', en: 'Okay, you are Busy today.' }),
  jobAnswered: (l: Lang, accept: boolean, v: Village) => accept
    ? pick(l, { pa: `ਠੀਕ ਹੈ। ${villageName(l, v)} ਵਾਲੇ ਘਰ ਨੂੰ ਦੱਸ ਦਿੱਤਾ।`, hi: `ठीक है। ${villageName(l, v)} वाले घर को बता दिया।`, en: `Okay. The household in ${v} has been told.` })
    : pick(l, { pa: 'ਕੋਈ ਗੱਲ ਨਹੀਂ। ਅਸੀਂ ਹੋਰ ਮਿਸਤਰੀ ਲੱਭ ਲਵਾਂਗੇ।', hi: 'कोई बात नहीं। हम दूसरा मिस्त्री ढूँढ लेंगे।', en: "No problem. We'll find someone else." }),
  alreadyListed: (l: Lang, n: string) => pick(l, { pa: `${n} ਪਹਿਲਾਂ ਹੀ ਕੀਵੋ ਤੇ ਹਨ। ਧੰਨਵਾਦ!`, hi: `${n} पहले से कीवो पर हैं। धन्यवाद!`, en: `${n} is already on Kivo. Thank you!` }),
  /* referral partner */
  refAsk: (l: Lang, t: Trade, v: Village) => pick(l, { pa: `ਕੀ ਤੁਸੀਂ ${villageName(l, v)} ਦੇ ਨੇੜੇ ਕੋਈ ${tradeWord(l, t)} ਜਾਣਦੇ ਹੋ?`, hi: `क्या आप ${villageName(l, v)} के पास कोई ${tradeWord(l, t)} जानते हैं?`, en: `Do you know a ${tradeWord(l, t)} near ${v}?` }),
}
