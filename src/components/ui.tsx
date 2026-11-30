import { useEffect, type ReactNode } from 'react'
import type { Lang, Provider, Verification } from '../lib/types'
import type { Match } from '../lib/data'
import { M, TRADE_ICON, TRADE_NAME } from '../lib/i18n'
import { useVoice, type FinalHandler } from '../lib/voice'
import { useStore } from '../lib/store'

export function MicIcon({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="2" width="6" height="12" rx="3" fill="currentColor" />
      <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8" />
    </svg>
  )
}

export function Waveform() {
  return (
    <div className="flex items-center justify-center gap-1.5 h-10" aria-hidden>
      {[0.1, 0.35, 0.2, 0.5, 0.15, 0.4, 0.25].map((d, i) => (
        <span key={i} className="wave-bar w-2 h-10 rounded-full bg-ksaffron" style={{ animationDelay: `${d}s` }} />
      ))}
    </div>
  )
}

/** The primary interaction. Shows waveform + live transcript while listening. */
export function MicButton({ onFinal, label, size = 'lg', simulatedInterim }: { onFinal: FinalHandler; label?: string; size?: 'lg' | 'md'; simulatedInterim?: string }) {
  const v = useVoice()
  const { lang } = useStore()
  const { register } = v
  useEffect(() => register(onFinal), [register, onFinal])
  const dim = size === 'lg' ? 'w-44 h-44' : 'w-28 h-28'
  const live = simulatedInterim ?? (v.listening ? v.interim : '')
  const active = v.listening || !!simulatedInterim
  if (v.tapOnly) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-kink/30 bg-white px-4 py-3 text-center" role="status">
        <div className="text-2xl">🔇👆</div>
        <div className="font-semibold">{M.tapOnly(lang)}</div>
        <div className="text-xs opacity-60">{v.tapOnlyReason}</div>
        <WisprKeyNotice />
        {live && <div className="mt-2 text-lg italic">“{live}” <DemoTag label="Demo voice" /></div>}
      </div>
    )
  }
  return (
    <div className="flex flex-col items-center gap-3">
      <button
        onClick={() => (v.listening ? v.stop() : v.listen(onFinal))}
        className={`relative ${dim} rounded-full grid place-items-center text-white shadow-xl transition active:scale-95 focus:outline-none focus-visible:ring-8 focus-visible:ring-ksaffron/40 ${active ? 'bg-ksaffron' : 'bg-kgreen'}`}
        aria-label={active ? M.tapStop(lang) : label ?? M.micPrompt(lang)}
      >
        {active && <span className="pulse-ring absolute inset-0 rounded-full bg-ksaffron" />}
        <MicIcon className={size === 'lg' ? 'w-20 h-20 relative' : 'w-12 h-12 relative'} />
      </button>
      {active ? <Waveform /> : null}
      <div className="text-center text-xl font-bold min-h-7">{active ? M.listening(lang) : label ?? M.micPrompt(lang)}</div>
      {v.providerName === 'Wispr Flow' && <div className="text-xs font-bold text-kgreen bg-kgreen/10 rounded-full px-3 py-1">🎙 Powered by Wispr Flow</div>}
      <WisprKeyNotice />
      {live && <div className="max-w-md text-center text-lg italic bg-white rounded-xl px-4 py-2 shadow-sm border border-kgreen/20">“{live}”</div>}
      {v.showLangSwitch && !active && <LangSwitch />}
    </div>
  )
}

/** Shown when the server has no WISPR_API_KEY: the app still works with browser speech recognition. */
export function WisprKeyNotice() {
  const { wisprStatus } = useVoice()
  if (wisprStatus !== 'not-configured' && wisprStatus !== 'failed-fallback') return null
  return (
    <div className="mt-1 text-xs font-semibold text-[#8a5a00] bg-ksaffron/15 border border-ksaffron/40 rounded-full px-3 py-1 text-center">
      {wisprStatus === 'not-configured' ? '⚠ Wispr Flow key not set (WISPR_API_KEY) – using browser speech' : '⚠ Wispr Flow unavailable – using browser speech'}
    </div>
  )
}

export function LangSwitch() {
  const { lang, setLang } = useStore()
  const v = useVoice()
  return (
    <div className="flex gap-2" role="group" aria-label="Language">
      {(['pa-IN', 'hi-IN', 'en-IN'] as Lang[]).map((l) => (
        <button key={l} onClick={() => { setLang(l); v.resetFailures() }}
          className={`px-4 py-2 rounded-full text-lg font-semibold border-2 ${l === lang ? 'bg-kgreen text-white border-kgreen' : 'bg-white border-kgreen/40'}`}>
          {({ 'pa-IN': 'ਪੰਜਾਬੀ', 'hi-IN': 'हिंदी', 'en-IN': 'English' })[l]}
        </button>
      ))}
    </div>
  )
}

export function BigButton({ children, onClick, tone = 'green', className = '', disabled }: { children: ReactNode; onClick?: () => void; tone?: 'green' | 'saffron' | 'white' | 'red' | 'grey'; className?: string; disabled?: boolean }) {
  const tones = {
    green: 'bg-kgreen text-white border-kgreen-dark',
    saffron: 'bg-ksaffron text-kink border-[#c98500]',
    white: 'bg-white text-kink border-kink/15',
    red: 'bg-[#C62828] text-white border-[#8e1c1c]',
    grey: 'bg-[#e9e6dc] text-kink border-[#cfcabb]',
  }
  return (
    <button disabled={disabled} onClick={onClick}
      className={`min-h-16 rounded-2xl border-b-4 px-5 py-3 text-xl font-bold shadow-sm active:translate-y-0.5 active:border-b-2 disabled:opacity-40 ${tones[tone]} ${className}`}>
      {children}
    </button>
  )
}

export function YesNo({ onYes, onNo, yesLabel, noLabel }: { onYes: () => void; onNo: () => void; yesLabel?: string; noLabel?: string }) {
  const { lang } = useStore()
  return (
    <div className="grid grid-cols-2 gap-3 w-full">
      <BigButton onClick={onYes} className="text-2xl">✅ {yesLabel ?? M.yes(lang)}</BigButton>
      <BigButton onClick={onNo} tone="white" className="text-2xl">✖️ {noLabel ?? M.no(lang)}</BigButton>
    </div>
  )
}

export function KivoSays({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-3 items-start w-full">
      <div className="shrink-0 w-11 h-11 rounded-full bg-kgreen text-white grid place-items-center font-extrabold text-lg">K</div>
      <div className="bg-white rounded-2xl rounded-tl-sm px-4 py-3 text-xl font-semibold leading-snug shadow-sm border border-kgreen/15 flex-1">{children}</div>
    </div>
  )
}

export function UserSaid({ text, demo }: { text: string; demo?: boolean }) {
  if (!text) return null
  return (
    <div className="flex justify-end w-full">
      <div className="bg-ksaffron/20 border border-ksaffron/50 rounded-2xl rounded-tr-sm px-4 py-2 text-lg max-w-[85%]">
        🗣️ “{text}” {demo && <DemoTag label="Demo voice" />}
      </div>
    </div>
  )
}

export function DemoTag({ label = 'Demo' }: { label?: string }) {
  return <span className="inline-block align-middle ml-1 rounded-md bg-kink/80 text-white text-[11px] font-bold uppercase tracking-wide px-1.5 py-0.5">{label}</span>
}

export function VerificationBadge({ v }: { v: Verification }) {
  const s = {
    'Phone-verified': ['📞✔', 'bg-kgreen text-white'],
    'Community-referred': ['🤝', 'bg-ksaffron text-kink'],
    'Self-registered': ['📝', 'bg-[#e9e6dc] text-kink'],
  }[v]
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold ${s[1]}`}>{s[0]} {v}</span>
}

export function ProviderCard({ m, lang, offline, onBook, onAnother }: { m: Match; lang: Lang; offline?: boolean; onBook: () => void; onAnother: () => void }) {
  const p = m.provider
  return (
    <div className="w-full bg-white rounded-3xl shadow-md border-2 border-kgreen/30 overflow-hidden">
      <div className="p-5 flex gap-4 items-center">
        <div className="w-16 h-16 rounded-2xl bg-kgreen/10 grid place-items-center text-4xl shrink-0">{TRADE_ICON[p.trade]}</div>
        <div className="flex-1 min-w-0">
          <div className="text-2xl font-extrabold leading-tight">{p.name}</div>
          <div className="text-lg opacity-80">{TRADE_NAME[p.trade]} · {p.village}</div>
          <div className="mt-1 flex flex-wrap gap-1.5"><VerificationBadge v={p.verification} /></div>
        </div>
      </div>
      <div className="grid grid-cols-3 text-center border-t border-kink/10">
        <Stat big={`${m.distanceKm} km`} small="door / away" />
        <Stat big={`${m.etaMin} min`} small="ETA" demo />
        <Stat big={`₹${p.visitCharge}`} small="visit" />
      </div>
      <div className="px-5 py-2 text-sm flex justify-between bg-kcream border-t border-kink/10">
        <span>{p.ratingCount ? `⭐ ${p.rating.toFixed(1)} (${p.ratingCount})` : "🆕 New on Kivo"}</span>
        <span className="text-kgreen font-semibold">● {p.availability}</span>
      </div>
      <TrustLine p={p} />
      {p.referralSource && (
        <div className="px-5 py-2 text-sm bg-ksaffron/10 border-t border-ksaffron/30">
          🤝 Referred by <b>{p.referralSource.partnerName}</b>, {p.referralSource.partnerVillage}{p.landmark ? ` · ${p.landmark}` : ''}
        </div>
      )}
      {offline && (
        <div className="px-5 py-3 bg-[#fff4d6] border-t border-ksaffron/40 space-y-1">
          <div className="font-bold">📵 No network? A phone call still works:</div>
          {p.phone.includes('(Demo)')
            ? <div className="text-xl font-extrabold">📞 {p.phone.replace(' (Demo)', '')} <DemoTag label="Not a real number" /></div>
            : <a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} className="block text-center rounded-2xl bg-kgreen text-white text-xl font-extrabold py-3">📞 Call {p.name}</a>}
          <div className="text-xs opacity-70">Shown because {p.name} agreed to share their number on Kivo.</div>
        </div>
      )}
      {!m.withinFirstRadius && <div className="px-5 py-2 text-sm bg-[#fff4d6]">10 km vich koi nahi mileya – eh door ton aa sakde ne.</div>}
      <div className="grid grid-cols-2 gap-3 p-4">
        <BigButton onClick={onBook}>✅ {M.book(lang)}</BigButton>
        <BigButton onClick={onAnother} tone="white">🔄 {M.findAnother(lang)}</BigButton>
      </div>
    </div>
  )
}

/** Track record from Kivo bookings. A referral or self-registration alone is never shown as proof of quality. */
export function TrustLine({ p }: { p: Provider }) {
  const done = p.jobsDone ?? 0, ns = p.noShows ?? 0, cp = p.complaints ?? 0
  return (
    <div className="px-5 py-2 text-sm flex flex-wrap gap-x-4 gap-y-1 border-t border-kink/10">
      <span>✔ {done} {done === 1 ? 'job' : 'jobs'} done on Kivo</span>
      {ns > 0 && <span className="text-[#C62828] font-semibold">⚠ {ns} no-show{ns > 1 ? 's' : ''}</span>}
      {cp > 0 && <span className="text-[#C62828] font-semibold">⚠ {cp} complaint{cp > 1 ? 's' : ''}</span>}
      {done === 0 && <span className="opacity-70">No Kivo history yet</span>}
    </div>
  )
}

function Stat({ big, small, demo }: { big: string; small: string; demo?: boolean }) {
  return (
    <div className="py-3 border-r last:border-r-0 border-kink/10">
      <div className="text-xl font-extrabold">{big}</div>
      <div className="text-xs opacity-60">{small}{demo && <DemoTag />}</div>
    </div>
  )
}

/** A simulated technician phone used for request acceptance and consent calls. */
export function PhoneSim({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="w-full max-w-sm mx-auto rounded-[2rem] border-[6px] border-kink bg-kink p-1 shadow-2xl">
      <div className="rounded-[1.5rem] bg-[#f3f7f3] p-4 space-y-3">
        <div className="flex items-center justify-between text-xs font-bold text-kink/60">
          <span>📱 {title}</span><DemoTag label="Simulated call" />
        </div>
        {children}
      </div>
    </div>
  )
}

export function Stars({ value, onPick }: { value?: number; onPick: (n: number) => void }) {
  return (
    <div className="flex justify-center gap-2">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} onClick={() => onPick(n)} aria-label={`${n}`}
          className={`w-14 h-14 rounded-2xl text-3xl border-2 ${value && n <= value ? 'bg-ksaffron border-ksaffron' : 'bg-white border-kink/15'}`}>
          ★<span className="sr-only">{n}</span>
        </button>
      ))}
    </div>
  )
}

export function Spinner({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-6">
      <div className="w-16 h-16 rounded-full border-[6px] border-kgreen/20 border-t-kgreen spin-slow" />
      <div className="text-xl font-bold">{label}</div>
    </div>
  )
}
