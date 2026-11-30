import type { Lang, Trade, Village } from './types'

type L3 = { pa: string; hi: string; en: string }
const pick = (lang: Lang, m: L3) => (lang === 'pa-IN' ? m.pa : lang === 'hi-IN' ? m.hi : m.en)

export const LANG_LABEL: Record<Lang, string> = { 'pa-IN': 'ਪੰਜਾਬੀ', 'hi-IN': 'हिंदी', 'en-IN': 'English' }

export const TRADE_NAME: Record<Trade, string> = {
  pump_mechanic: 'Pump Mechanic', electrician: 'Electrician', plumber: 'Plumber', vehicle_mechanic: 'Vehicle Mechanic',
}
export const TRADE_ICON: Record<Trade, string> = { plumber: '🚰', electrician: '⚡', pump_mechanic: '⚙️', vehicle_mechanic: '🚜' }

const tradeWord = (lang: Lang, t: Trade) =>
  ({ pump_mechanic: lang === 'en-IN' ? 'pump mechanic' : 'mechanic', electrician: 'electrician', plumber: 'plumber', vehicle_mechanic: 'mechanic' })[t]

function problemPhrase(lang: Lang, t: Trade, vehicleNoun?: string): string {
  switch (t) {
    case 'pump_mechanic': return pick(lang, { pa: 'Tuhadi motor kharab hai', hi: 'Aapki motor kharab hai', en: 'Your motor is not working' })
    case 'electrician': return pick(lang, { pa: 'Tuhade ghar bijli di problem hai', hi: 'Aapke ghar bijli ki problem hai', en: 'You have an electrical problem' })
    case 'plumber': return pick(lang, { pa: 'Tuhade ghar paani di problem hai', hi: 'Aapke ghar paani ki problem hai', en: 'You have a water / plumbing problem' })
    case 'vehicle_mechanic': {
      const n = vehicleNoun ?? (lang === 'en-IN' ? 'vehicle' : 'gaddi')
      const fem = ['gaddi', 'gadi', 'gaadi', 'car', 'bike', 'scooty'].includes(n)
      return pick(lang, { pa: `Tuhad${fem ? 'i' : 'a'} ${n} kharab hai`, hi: `Aap${fem ? 'ki' : 'ka'} ${n} kharab hai`, en: `Your ${n} needs repair` })
    }
  }
}

export const M = {
  tagline: (l: Lang) => pick(l, { pa: 'Just Say What You Need', hi: 'Just Say What You Need', en: 'Just Say What You Need' }),
  micPrompt: (l: Lang) => pick(l, { pa: 'Bolo – ki problem hai?', hi: 'Boliye – kya problem hai?', en: "Speak – what's the problem?" }),
  listening: (l: Lang) => pick(l, { pa: 'Sun rahi haan…', hi: 'Sun rahi hoon…', en: 'Listening…' }),
  tapStop: (l: Lang) => pick(l, { pa: 'Rokan layi dabao', hi: 'Rokne ke liye dabaiye', en: 'Tap to stop' }),
  orTap: (l: Lang) => pick(l, { pa: 'Jaan button dabao', hi: 'Ya button dabaiye', en: 'Or tap a button' }),
  yes: (l: Lang) => pick(l, { pa: 'Haan', hi: 'Haan', en: 'Yes' }),
  no: (l: Lang) => pick(l, { pa: 'Nahi', hi: 'Nahi', en: 'No' }),
  readback: (l: Lang, t: Trade, v: Village, noun?: string) =>
    pick(l, {
      pa: `${problemPhrase(l, t, noun)}, ${v} vich ${tradeWord(l, t)} chahida. Theek hai?`,
      hi: `${problemPhrase(l, t, noun)}, ${v} mein ${tradeWord(l, t)} chahiye. Theek hai?`,
      en: `${problemPhrase(l, t, noun)}. You need a ${tradeWord(l, t)} in ${v}. Is that right?`,
    }),
  askService: (l: Lang) => pick(l, { pa: 'Ki kamm hai? Bolo jaan button dabao.', hi: 'Kya kaam hai? Boliye ya button dabaiye.', en: 'What do you need? Speak or tap.' }),
  askVillage: (l: Lang) => pick(l, { pa: 'Kehde pind vich?', hi: 'Kaunse gaon mein?', en: 'Which village?' }),
  chooseVillage: (l: Lang, vs: Village[]) => vs.join(pick(l, { pa: ' ya ', hi: ' ya ', en: ' or ' })) + '?',
  retryRequest: (l: Lang) => pick(l, { pa: 'Theek hai, fer to dasso – ki problem hai?', hi: 'Theek hai, phir se bataiye – kya problem hai?', en: 'Okay, please tell me again – what is the problem?' }),
  searching: (l: Lang) => pick(l, { pa: 'Nede technician labh rahi haan…', hi: 'Paas ke technician dhoondh rahi hoon…', en: 'Finding technicians nearby…' }),
  found: (l: Lang, name: string, km: number, eta: number, c: number) =>
    pick(l, {
      pa: `${name} mil gaye. ${km} km door, ${eta} minute vich aa sakde ne. Visit ₹${c}. Book karan?`,
      hi: `${name} mil gaye. ${km} km door, ${eta} minute mein aa sakte hain. Visit ₹${c}. Book karein?`,
      en: `Found ${name}, ${km} km away, can arrive in ${eta} minutes. Visit ₹${c}. Book?`,
    }),
  jobStatusSet: (l: Lang, s: string) => pick(l, { pa: `Theek hai, ghar walean nu dass ditta: ${s}.`, hi: `Theek hai, ghar walon ko bata diya: ${s}.`, en: `Done. The household now sees: ${s}.` }),
  otpSent: (l: Lang) => pick(l, { pa: 'Tuhade phone te code bhejeya hai. Oh code likho.', hi: 'Aapke phone par code bheja hai. Woh code likhiye.', en: 'We sent a code to your phone. Enter it here.' }),
  otpWrong: (l: Lang) => pick(l, { pa: 'Code galat hai. Dobara likho.', hi: 'Code galat hai. Dobara likhiye.', en: 'That code is wrong. Please try again.' }),
  otpOk: (l: Lang) => pick(l, { pa: 'Tuhada phone verify ho gaya.', hi: 'Aapka phone verify ho gaya.', en: 'Your phone is verified.' }),
  savedOffline: (l: Lang) => pick(l, { pa: 'Network nahi hai. Tuhadi request phone te save ho gayi, network aunde hi bhej devange.', hi: 'Network nahi hai. Aapki request phone par save ho gayi, network aate hi bhej denge.', en: 'No network. Your request is saved on this phone and will be sent as soon as the network is back.' }),
  sentNow: (l: Lang) => pick(l, { pa: 'Network aa gaya. Tuhadi request bhej ditti hai.', hi: 'Network aa gaya. Aapki request bhej di gayi hai.', en: 'Network is back. Your request has been sent.' }),
  askingLocals: (l: Lang) => pick(l, { pa: 'Kivo nede de dukandar te sarpanch ton puchh reha hai. Jawab aunde hi dassange.', hi: 'Kivo paas ke dukandar aur sarpanch se pooch raha hai. Jawab aate hi batayenge.', en: 'Kivo is asking trusted shopkeepers and the sarpanch nearby. We will tell you as soon as someone replies.' }),
  reported: (l: Lang) => pick(l, { pa: 'Tuhadi shikayat save ho gayi. Kivo is nu dekhega.', hi: 'Aapki shikayat save ho gayi. Kivo ise dekhega.', en: 'Your report is saved. Kivo will look into it.' }),
  waitingFor: (l: Lang, n: string) => pick(l, { pa: `${n} de jawab di udeek…`, hi: `${n} ke jawab ka intezaar…`, en: `Waiting for ${n} to answer…` }),
  sending: (l: Lang, n: string) => pick(l, { pa: `${n} nu request bhej rahi haan.`, hi: `${n} ko request bhej rahi hoon.`, en: `Sending the request to ${n}.` }),
  accepted: (l: Lang, n: string) => pick(l, { pa: `${n} ne request accept kar layi hai. Booking confirm karan?`, hi: `${n} ne request accept kar li hai. Booking confirm karein?`, en: `${n} accepted the request. Confirm the booking?` }),
  techDeclined: (l: Lang, n: string) => pick(l, { pa: `${n} hun nahi aa sakde. Hor koi labhiye?`, hi: `${n} abhi nahi aa sakte. Kisi aur ko dhoondhein?`, en: `${n} can't come now. Find someone else?` }),
  booked: (l: Lang, n: string, eta: number) => pick(l, { pa: `Booking pakki! ${n} lagbhag ${eta} minute vich aa rahe ne.`, hi: `Booking pakki! ${n} lagbhag ${eta} minute mein aa rahe hain.`, en: `Booked! ${n} will arrive in about ${eta} minutes.` }),
  status: (l: Lang, s: string, n: string) =>
    ({
      'On the way': pick(l, { pa: `${n} raste vich ne.`, hi: `${n} raaste mein hain.`, en: `${n} is on the way.` }),
      Arrived: pick(l, { pa: `${n} pahunch gaye ne.`, hi: `${n} pahunch gaye hain.`, en: `${n} has arrived.` }),
      Done: pick(l, { pa: 'Kamm ho gaya? 1 ton 5 tak rating deo.', hi: 'Kaam ho gaya? 1 se 5 tak rating dijiye.', en: 'Is the work done? Rate from 1 to 5.' }),
    })[s] ?? '',
  thanks: (l: Lang, r: number) => pick(l, { pa: `Dhanvaad! Tusi ${r} rating diti.`, hi: `Dhanyavaad! Aapne ${r} rating di.`, en: `Thank you! You gave ${r} stars.` }),
  ratingRetry: (l: Lang) => pick(l, { pa: '1 ton 5 vich number bolo, jaan star dabao.', hi: '1 se 5 mein number boliye, ya star dabaiye.', en: 'Say a number from 1 to 5, or tap a star.' }),
  noBooking: (l: Lang) => pick(l, { pa: 'Theek hai, koi booking nahi kiti.', hi: 'Theek hai, koi booking nahi ki.', en: 'Okay, no booking was made.' }),
  noneListed: (l: Lang, v: Village, t: Trade) =>
    pick(l, {
      pa: `${v} vich hun ${tradeWord(l, t)} listed nahi hai. Main local referral partners ton puchhdi haan.`,
      hi: `${v} mein abhi ${tradeWord(l, t)} listed nahi hai. Main local referral partners se poochhti hoon.`,
      en: `No ${tradeWord(l, t)} is listed in ${v} yet. I'm asking local referral partners.`,
    }),
  partnerSaid: (l: Lang, p: string, q: string) => pick(l, { pa: `${p} ne dassya: ${q}`, hi: `${p} ne bataya: ${q}`, en: `${p} says: ${q}` }),
  callingTech: (l: Lang, n: string) => pick(l, { pa: `Main ${n} nu puchh rahi haan. Ohna di marzi ton bina kuch nahi joreya javega.`, hi: `Main ${n} se pooch rahi hoon. Unki marzi ke bina kuch nahi joda jayega.`, en: `I'm asking ${n}. Nothing is added without their consent.` }),
  q1: (l: Lang) => pick(l, { pa: 'Ki tusi eh job lai sakde ho?', hi: 'Kya aap yeh job le sakte hain?', en: 'Can you take this job?' }),
  q2: (l: Lang) => pick(l, { pa: 'Ki asi tuhadda number Kivo te share kar sakde haan?', hi: 'Kya hum aapka number Kivo par share kar sakte hain?', en: 'May we share your number on Kivo?' }),
  added: (l: Lang, n: string) => pick(l, { pa: `${n} hun Kivo te hai. Agle ghar vi ohna nu labh sakange.`, hi: `${n} ab Kivo par hain. Agle ghar bhi unhe dhoondh sakenge.`, en: `${n} is now on Kivo. Future households can find them directly.` }),
  refused: (l: Lang, n: string) => pick(l, { pa: `${n} ne haan nahi kiti. Ohna nu Kivo te nahi joreya.`, hi: `${n} ne haan nahi kaha. Unhe Kivo par nahi joda gaya.`, en: `${n} did not agree. They were NOT added to Kivo.` }),
  noReferral: (l: Lang) => pick(l, { pa: 'Hun koi jawab nahi mileya. Thodi der baad fer koshish karange.', hi: 'Abhi koi jawab nahi mila. Thodi der baad phir koshish karenge.', en: 'No reply yet. We will try again shortly.' }),
  notUnderstood: (l: Lang) => pick(l, { pa: 'Maaf karna, samajh nahi aaya. Fer to bolo.', hi: 'Maaf kijiye, samajh nahi aaya. Phir se boliye.', en: "Sorry, I didn't catch that. Please say it again." }),
  offerSwitch: (l: Lang) => pick(l, { pa: 'Kisi hor bhasha vich bolna hai? Jaan button dabao.', hi: 'Kisi aur bhasha mein bolna hai? Ya button dabaiye.', en: 'Try another language? Or tap a button.' }),
  tapOnly: (l: Lang) => pick(l, { pa: 'Mic nahi chal reha – button naal chalao', hi: 'Mic nahi chal raha – button se chalaiye', en: 'Mic unavailable – use the buttons' }),
  netError: (l: Lang) => pick(l, { pa: 'Internet di dikkat – button naal chalao', hi: 'Internet ki dikkat – button se chalaiye', en: 'Network problem – use the buttons' }),
  safety: (l: Lang) =>
    pick(l, {
      pa: 'Us jagah ton door ho jao. Taaran ya electrical equipment nu hath na lao. Gas leak hove taan koi switch operate na karo. Emergency vich 112 te call karo.',
      hi: 'Us jagah se door ho jaiye. Taaron ya bijli ke saamaan ko haath na lagaiye. Gas leak ho to koi switch na chalaiye. Emergency mein 112 par call kijiye.',
      en: 'Move away from that place. Do not touch wires or electrical equipment. If gas is leaking, do not operate any switch. In an emergency call 112.',
    }),
  safeAck: (l: Lang) => pick(l, { pa: 'Main surakhit haan – agge chalo', hi: 'Main surakshit hoon – aage chalein', en: "I'm safe – continue" }),
  findAnother: (l: Lang) => pick(l, { pa: 'Hor labho', hi: 'Aur dhoondho', en: 'Find another' }),
  book: (l: Lang) => pick(l, { pa: 'Book karo', hi: 'Book karo', en: 'Book' }),
  startOver: (l: Lang) => pick(l, { pa: 'Nawan kamm', hi: 'Naya kaam', en: 'New request' }),
  /* technician */
  regPrompt: (l: Lang) => pick(l, { pa: 'Apna naam, kamm, pind te kinne km tak jaande ho – bolo', hi: 'Apna naam, kaam, gaon aur kitne km tak jaate hain – boliye', en: 'Say your name, trade, village and service distance' }),
  regReadback: (l: Lang, n: string, t: Trade, v: Village, km: number) =>
    pick(l, {
      pa: `${n} ji, tusi ${v} de ${tradeWord(l, t)} ho te ${km} kilometer tak service karde ho. Theek hai?`,
      hi: `${n} ji, aap ${v} ke ${tradeWord(l, t)} hain aur ${km} kilometer tak service karte hain. Theek hai?`,
      en: `${n}, you are a ${tradeWord(l, t)} in ${v} serving up to ${km} km. Is that right?`,
    }),
  regSaved: (l: Lang, n: string) => pick(l, { pa: `${n} ji, tuhada profile save ho gaya.`, hi: `${n} ji, aapka profile save ho gaya.`, en: `${n}, your profile is saved.` }),
  availPrompt: (l: Lang) => pick(l, { pa: '"Hun free haan" jaan "Aaj busy haan" bolo', hi: '"Abhi free hoon" ya "Aaj busy hoon" boliye', en: 'Say "I\'m free now" or "Busy today"' }),
  availSet: (l: Lang, a: 'Available' | 'Busy') =>
    a === 'Available' ? pick(l, { pa: 'Theek hai, tusi hun Available ho.', hi: 'Theek hai, aap ab Available hain.', en: 'Okay, you are now Available.' }) : pick(l, { pa: 'Theek hai, tusi aaj Busy ho.', hi: 'Theek hai, aap aaj Busy hain.', en: 'Okay, you are Busy today.' }),
  /* referral partner */
  refAsk: (l: Lang, t: Trade, v: Village) => pick(l, { pa: `Ki tusi ${v} de nede koi ${tradeWord(l, t)} jaande ho?`, hi: `Kya aap ${v} ke paas koi ${tradeWord(l, t)} jaante hain?`, en: `Do you know a ${tradeWord(l, t)} near ${v}?` }),
}
