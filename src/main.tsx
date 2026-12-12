import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import './index.css'
import App from './App'

const isWebHost =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'https:' || window.location.protocol === 'http:')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {isWebHost && <Analytics />}
  </StrictMode>,
)
