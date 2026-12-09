import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AnimateUIProvider } from '@animate-ui/react/provider'
import { TooltipProvider } from '@/components/ui/tooltip'
import './app.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AnimateUIProvider><TooltipProvider><App /></TooltipProvider></AnimateUIProvider>
  </StrictMode>,
)
