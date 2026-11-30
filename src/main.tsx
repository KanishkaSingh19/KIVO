import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { StoreProvider } from './lib/store'
import { VoiceProvider } from './lib/voice'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <VoiceProvider>
        <App />
      </VoiceProvider>
    </StoreProvider>
  </StrictMode>,
)

// Offline support: save the app on the phone so it opens without network (production builds only).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}) })
}
