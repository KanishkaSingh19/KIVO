# Kivo – Just Say What You Need

A voice-first way for rural households in Punjab to find a plumber, electrician, pump mechanic or vehicle mechanic,
by speaking in Punjabi, Hindi, English or a mix of them.

**Live app:** https://kivo-onestop.vercel.app/ (use Chrome and allow the microphone)

**Presenter mode for judges:** https://kivo-onestop.vercel.app/?demo adds a **Demo Mode** button with scripted
flows (simulated voice, no mic needed) and labels showing which data is simulated. Open `?demo=off` to hide it again.

## The idea: what if the technician isn't on Google?
Most village technicians have no website or online listing. When Kivo finds nobody listed nearby, it asks trusted
locals (a shopkeeper or the sarpanch) for a recommendation. Then it asks that technician for consent, both to take the
job and to be listed. Only with both yeses does the technician join Kivo, so the next household finds them directly.

## Features
- **Household:** say the problem ("Saadi motor band ho gayi, Sanaur vich mechanic chahida"). Kivo reads it back and
  shows the nearest technician with distance, arrival time and visit charge. A booking needs both the technician and
  the household to agree. Then it shows status updates and takes a spoken rating.
- **Community discovery:** if nobody is listed, Kivo gets a local referral and asks the technician for consent.
- **Technician:** register by voice ("Mera naam Harpreet, plumber, Ghanaur, 15 kilometer") and set availability
  ("Hun free haan").
- **Referral partner:** a shopkeeper or sarpanch recommends technicians who aren't on Kivo yet.
- **Safety:** words like "current lag gaya", "spark" or "gas" stop the flow and show a 112 emergency button.
- **Built for low literacy:** large buttons for every voice action, a tap-only mode when the mic is unavailable,
  spoken replies, and tolerance for misspelled village names ("Sanor" → Sanaur).

Covers six villages in Patiala district: Sanaur, Bahadurgarh, Dakala, Ghanaur, Devigarh and Shutrana.

## Try it
Open the app with `?demo`, then tap **Demo Mode** at the top:
- **Demo A:** motor problem in Sanaur → Balwinder Singh found → both confirm → booked → rating.
- **Demo B:** wiring problem in Dakala → no electrician listed → Sharma General Store recommends Raju → Raju consents
  → added to Kivo → booked.
- **Demo C** (after B): the next Dakala household finds Raju directly.

**Live across tabs (all three roles talking to each other):** open Kivo in two or three browser tabs side by side.
1. **Ghar tab:** tap **Electricity**, then **Dakala**, then **Haan**. Nobody is listed, so the request goes to local partners.
2. **Referral tab** (red badge): open the request as Sharma General Store and say or type "Raju electrician, bus stand de kol".
3. **Mistri tab** (red badge): Raju gets Kivo's consent call. Answer **Haan** to both questions.
4. **Ghar tab:** Raju has joined. Confirm, and the booking is made.

For a registered technician, ask for a **Motor / Pump** in **Sanaur** and accept the job as Balwinder on the Mistri tab.
The tabs share data through the browser's storage, so they must be in the same browser.

**Works with patchy or no network:** villages often lose signal, so Kivo keeps working offline.
- After the first visit the app is saved on the phone and opens with no network (it can also be installed to the home screen).
- With no network, voice switches to the tap buttons (browser speech recognition needs internet).
- A request made offline is saved on the phone and sent by itself when the network returns.
- The technician card shows their number so the household can still phone them (only for technicians who agreed to share it).

To try it (with `?demo`): **Demo Mode → 📵 Simulate no network**, make a request, then tap **Reconnect** in the grey bar.

Add `#debug` to the URL to see each spoken sentence turn into structured intent JSON.

## Run
```
docker compose up --build
```
Open http://localhost:3000. No `.env` file or keys are needed.

Without Docker (Node 20.19+):
```
npm install
npm run dev    # http://localhost:5173
npm test
```

## Voice and Wispr Flow
Voice input uses the browser's speech recognition (Punjabi, Hindi and English). Kivo's own parser understands mixed
speech, Gurmukhi and Devanagari text, and small misspellings.

A Wispr Flow API integration is built but switched off, because Wispr's API needs organisation approval, which this
project doesn't have. It would send audio through a server function (`api/transcribe.ts`) so the key stays private,
with Kivo's village and trade words as Wispr's custom dictionary. It has been tested only against a fake Wispr
response. Setting `WISPR_API_KEY` on the server switches it on; without it the app uses the browser's speech
recognition and works normally. The Wispr status ("not configured") is shown in the debug panel (`#debug`).

## What's simulated
Technicians, distances, arrival times, technician replies, referral responses and booking status updates are demo
data. Every screen says so in a line at the bottom; with `?demo`, each simulated item is also labelled "Demo".
Phone numbers are fictional. All data stays in the browser (localStorage).

## Tech
React, TypeScript, Tailwind CSS and Vite. Main code:
- `src/lib/parser.ts`: turns speech into intent
- `src/lib/householdFlow.ts`: booking and referral flow
- `src/screens/`: household, technician and referral partner screens
