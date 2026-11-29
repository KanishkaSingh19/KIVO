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
Open **http://localhost:3000**. No `.env` file or secret keys are needed: the app starts and shows its main screen.
Without `WISPR_API_KEY`, the mic shows "Wispr Flow key not set" and falls back to the browser's speech recognition.
To enable Wispr Flow: `WISPR_API_KEY=fl-... docker compose up --build` (see `.env.example`).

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

## Voice: Wispr Flow
Speech-to-text runs on **[Wispr Flow](https://api-docs.wisprflow.ai/)**. The browser records the mic, converts it to
16 kHz mono 16-bit WAV, and sends it to our server function `api/transcribe.ts`. That function adds the Wispr key
and calls Wispr Flow's REST API with:
- `language`: `["pa","hi","en"]` (the selected language first; mixed speech is expected)
- `context.dictionary_context`: Kivo's vocabulary (six village names in Latin, Gurmukhi and Devanagari, trade words,
  common Punjabi/Hindi/English repair phrases); see `src/lib/vocab.ts`

The browser's Web Speech API is used only as a fallback when Wispr isn't configured or a call fails.
The debug panel (`#debug`) shows which recognizer is active, Wispr's detected language and response time.

**Setup:** set `WISPR_API_KEY` (server-side only, no `VITE_` prefix):
- Vercel: Project → Settings → Environment Variables → `WISPR_API_KEY`, then redeploy
- Local: copy `.env.example` to `.env.local`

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
