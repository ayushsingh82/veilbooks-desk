import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './vb.css'
import { WalletProvider } from "./wallet";
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WalletProvider><App /></WalletProvider>
  </StrictMode>,
)
