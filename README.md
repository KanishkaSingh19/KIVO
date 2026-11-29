# Kivo – Just Say What You Need

**Live demo: https://kivo-onestop.vercel.app/** (open in Chrome and allow the microphone for voice input; tap **Demo Mode** for the scripted flows)

Voice-first rural service discovery prototype for six villages in Patiala district
(Sanaur, Bahadurgarh, Dakala, Ghanaur, Devigarh, Shutrana).

**What if the technician isn't on Google?** Kivo asks trusted locals (shopkeepers, sarpanch),
gets the technician's explicit consent, and adds them, so the next household finds them directly.

## Run with Docker (one command)
```
docker compose up --build
```
Open **http://localhost:3000**. No `.env` file or secret keys are needed: the app starts and shows its main screen,
and voice input works through the browser's speech recognition (the mic shows "Wispr Flow key not set").

## Run without Docker
```
npm install
npm run dev      # dev server on http://localhost:5173
npm test         # parser, flow and Wispr proxy tests
npm run build && npm start   # production build on http://localhost:3000
```
Requires Node 20.19+. Use Chrome for voice input (the mic needs localhost or HTTPS).
- `#debug` in the URL (or 5 taps on the logo) opens the debug panel.
- `?tapOnly` forces tap-only mode.

## Voice and Wispr Flow
**What runs today:** the prototype's voice input uses the browser's built-in speech recognition (Web Speech API,
`pa-IN` / `hi-IN` / `en-IN`). Kivo's parser then handles mixed Punjabi/Hindi/English, Gurmukhi and Devanagari text,
and small misspellings of village and trade names.

**Wispr Flow API: built, not enabled.** A full Wispr Flow integration is in the code but switched off, because
Wispr's API access needs organisation approval, which this project does not have. With no key, the app runs
normally and the mic shows "Wispr Flow key not set". The integration:
- records the mic in the browser, converts it to 16 kHz mono 16-bit WAV, and sends it to our server function
  `api/transcribe.ts` (`server/wispr.ts`), so the key would never reach the browser
- calls Wispr Flow's REST API with `language: ["pa","hi","en"]`
- sends Kivo's vocabulary as `context.dictionary_context` (six village names in Latin, Gurmukhi and Devanagari, trade
  words, common repair phrases; see `src/lib/vocab.ts`)
- is covered by tests with a fake Wispr response (`src/lib/__tests__/wispr-proxy.test.ts`). It has not been run
  against the real Wispr API.

If API access is approved later, set `WISPR_API_KEY` on the server (Vercel environment variable, or `.env.local`;
never with a `VITE_` prefix) and Wispr Flow becomes the primary recognizer, with browser speech as the fallback.
The debug panel (`#debug`) shows which recognizer is active.

## Architecture
| File | Role |
|---|---|
| `src/lib/parser.ts` | Deterministic intent parser (language, trade, fuzzy village, safety, yes/no, rating, registration, referral, availability). Returns the exact Intent JSON shape from the spec. |
| `src/lib/vocab.ts` | Village/trade vocabulary in Latin, Gurmukhi and Devanagari; safety patterns; contextual vocabulary for speech biasing |
| `src/lib/householdFlow.ts` | Pure state machine for the household flow; every booking/provider change is an explicit transition |
| `src/lib/data.ts` | Demo providers, partners, distance table, ETA, search, simulated referral replies |
| `src/lib/wispr.ts` | Wispr Flow provider: recording, voice-activity stop, 16 kHz WAV encoding, calls `/api/transcribe` |
| `api/transcribe.ts`, `server/wispr.ts` | Vercel Function + shared proxy that holds `WISPR_API_KEY` and calls Wispr Flow |
| `src/lib/speech.ts` | `SpeechProvider` interface, Web Speech fallback, TTS |
| `src/lib/voice.tsx` | Mic state, error ladder (repeat → retry → language switch → tap), tap-only detection |
| `src/lib/store.tsx` | localStorage persistence + debug state (swap for an API client later) |
| `src/screens/*` | Household, Technician, Referral partner |
| `src/components/*` | UI kit, debug panel |

The parser (or a future LLM) only produces an Intent. It never books anything or edits provider data.
