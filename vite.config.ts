import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { wisprStatus, wisprTranscribe } from './server/wispr.js'

/** Serves /api/transcribe exactly like the Vercel Function (dev server AND `vite preview`, used by Docker). */
function wisprApi(apiKey: string | undefined): Plugin {
  const handler: Connect.NextHandleFunction = async (req, res) => {
    const send = (r: { status: number; json: unknown }) => {
      res.statusCode = r.status
      res.setHeader('Content-Type', 'application/json')
      res.setHeader('Cache-Control', 'no-store')
      res.end(JSON.stringify(r.json))
    }
    if (req.method === 'GET') return send(wisprStatus(apiKey))
    let raw = ''
    for await (const chunk of req) raw += chunk
    let body: unknown = null
    try { body = JSON.parse(raw) } catch { /* handled below */ }
    send(await wisprTranscribe(body, apiKey))
  }
  return {
    name: 'kivo-wispr-api',
    configureServer(server) { server.middlewares.use('/api/transcribe', handler) },
    configurePreviewServer(server) { server.middlewares.use('/api/transcribe', handler) },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '') // .env files + process.env; WISPR_API_KEY is used server-side only
  const apiKey = process.env.WISPR_API_KEY || env.WISPR_API_KEY
  return {
    plugins: [react(), tailwindcss(), wisprApi(apiKey)],
    server: { port: 5173 },
    // `npm start` / Docker: production build served on port 3000
    preview: { host: '0.0.0.0', port: Number(process.env.PORT) || 3000, strictPort: true, allowedHosts: true },
  }
})
