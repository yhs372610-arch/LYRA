import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import AdminPage from './pages/AdminPage.tsx'
import PrivacyPage from './pages/PrivacyPage.tsx'
import LandingPage from './pages/LandingPage.tsx'

const path = window.location.pathname

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {path === '/admin' ? <AdminPage />
    : path === '/privacy' ? <PrivacyPage />
    : path === '/app' ? <App />
    : <LandingPage />}
  </StrictMode>,
)
