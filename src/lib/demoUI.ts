/**
 * Presenter mode. Real users see a clean app. Presenter extras (Demo Mode scripts, explanation
 * banners, "Demo" labels, simulated phones with answer buttons) appear only when the link has
 * `?demo`, e.g. https://kivo-onestop.vercel.app/?demo. It is remembered on that browser until
 * `?demo=off` is opened.
 */
const KEY = 'kivo.demoUI'

function read(): boolean {
  try {
    const q = new URLSearchParams(location.search)
    if (q.has('demo')) {
      const on = q.get('demo') !== 'off'
      if (on) localStorage.setItem(KEY, '1')
      else localStorage.removeItem(KEY)
      return on
    }
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export const DEMO_UI: boolean = typeof window !== 'undefined' && read()
