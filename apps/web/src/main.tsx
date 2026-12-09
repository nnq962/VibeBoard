import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AnimateUIProvider } from '@animate-ui/react/provider'
import { ThemeProvider } from 'next-themes'
import { TooltipProvider } from '@/components/ui/tooltip'
import './app.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* index.html applies the initial theme before Vite loads React. */}
    <ThemeProvider attribute="class" storageKey="vibeboard-theme" defaultTheme="system" scriptProps={{ type: 'text/plain' }}>
      <AnimateUIProvider><TooltipProvider><App /></TooltipProvider></AnimateUIProvider>
    </ThemeProvider>
  </StrictMode>,
)
