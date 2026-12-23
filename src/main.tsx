import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@solana/wallet-adapter-react-ui/styles.css'
import './index.css'
import App from './App'
import { supabase } from './lib/supabase'
import { captureReferralCode, claimStoredReferral } from './lib/referrals'

// Invite links (?ref=CODE): remember the code, and hand it to the server
// as soon as the visitor is signed in.
captureReferralCode()
supabase.auth.onAuthStateChange((_event, session) => {
  if (session) void claimStoredReferral()
})


createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)