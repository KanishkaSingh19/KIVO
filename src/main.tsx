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
