import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { wisprStatus, wisprTranscribe } from './server/wispr.js'

/** Local dev: serve /api/transcribe exactly like the Vercel Function, key from .env.local. */
function wisprDevApi(apiKey: string | undefined): Plugin {
  return {
    name: 'kivo-wispr-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/transcribe', async (req, res) => {
        const send = (r: { status: number; json: unknown }) => {
          res.statusCode = r.status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(r.json))
        }
        if (req.method === 'GET') return send(wisprStatus(apiKey))
        let raw = ''
        for await (const chunk of req) raw += chunk
        let body: unknown = null
        try { body = JSON.parse(raw) } catch { /* handled below */ }
        send(await wisprTranscribe(body, apiKey))
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '') // includes non-VITE_ vars; used server-side only
  return {
    plugins: [react(), tailwindcss(), wisprDevApi(env.WISPR_API_KEY)],
    server: { port: 5173 },
  }
})
