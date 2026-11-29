# Kivo – Just Say What You Need

**Live demo: https://kivo-xi-liart.vercel.app/** (open in Chrome and allow the microphone for voice input; tap **Demo Mode** for the scripted flows)

Voice-first rural service discovery prototype for six villages in Patiala district
(Sanaur, Bahadurgarh, Dakala, Ghanaur, Devigarh, Shutrana).

**What if the technician isn't on Google?** Kivo asks trusted locals (shopkeepers, sarpanch),
gets the technician's explicit consent, and adds them, so the next household finds them directly.

## Run
```
npm install
npm run dev      # http://localhost:5173  (use Chrome for speech recognition)
npm test         # parser + flow acceptance tests
npm run build
```
- `#debug` in the URL (or 5 taps on the logo) opens the debug panel.
- `?tapOnly` forces tap-only mode.

## Architecture
| File | Role |
|---|---|
| `src/lib/parser.ts` | Deterministic intent parser (language, trade, fuzzy village, safety, yes/no, rating, registration, referral, availability). Returns the exact Intent JSON shape from the spec. |
| `src/lib/vocab.ts` | Village/trade vocabulary in Latin, Gurmukhi and Devanagari; safety patterns; contextual vocabulary for speech biasing |
| `src/lib/householdFlow.ts` | Pure state machine for the household flow; every booking/provider change is an explicit transition |
| `src/lib/data.ts` | Demo providers, partners, distance table, ETA, search, simulated referral replies |
| `src/lib/speech.ts` | `SpeechProvider` interface (Web Speech implementation + Wispr Flow adapter stub), TTS |
| `src/lib/voice.tsx` | Mic state, error ladder (repeat → retry → language switch → tap), tap-only detection |
| `src/lib/store.tsx` | localStorage persistence + debug state (swap for an API client later) |
| `src/screens/*` | Household, Technician, Referral partner |
| `src/components/*` | UI kit, debug panel |

The parser (or a future LLM) only produces an Intent. It never books anything or edits provider data.
