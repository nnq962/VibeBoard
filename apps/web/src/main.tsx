import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@/styles/globals.css'
import './workspace.css'
import { DirectionProvider } from '@/components/foundations/direction/direction'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DirectionProvider locale="vi-VN">
      <App />
    </DirectionProvider>
  </StrictMode>,
)
