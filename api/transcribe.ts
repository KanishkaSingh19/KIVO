import { wisprStatus, wisprTranscribe } from '../server/wispr.js'

/** Vercel Function: GET → is Wispr configured?  POST → transcribe via Wispr Flow. */
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export function GET() {
  const r = wisprStatus(process.env.WISPR_API_KEY)
  return json(r.status, r.json)
}

export async function POST(request: Request) {
  // Only accept calls from this site (basic protection for the server-held key).
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (origin && host && new URL(origin).host !== host) return json(403, { detail: 'Forbidden origin' })
  const body = await request.json().catch(() => null)
  const r = await wisprTranscribe(body, process.env.WISPR_API_KEY)
  return json(r.status, r.json)
}
