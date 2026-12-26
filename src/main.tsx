import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './i18n'
import App from './App.tsx'

// A tab left open across a deployment asks for a bundle that no longer exists: load the current version, once.
addEventListener('vite:preloadError', (e) => { const last = Number(sessionStorage.getItem('mitwaba.reload') ?? 0); if (Date.now() - last < 60_000) return; e.preventDefault(); sessionStorage.setItem('mitwaba.reload', String(Date.now())); location.reload() })

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
