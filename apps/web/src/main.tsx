import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@astryxdesign/core/reset.css'
import '@astryxdesign/core/astryx.css'
import { Theme } from '@astryxdesign/core/theme'
import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import vietnamese from '@astryxdesign/core/locales/vi-VN.generated.js'
import { App } from './App'
import { themes, defaultThemeSlug } from './astryx-themes'
import './workspace.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <InternationalizationProvider locale="vi-VN" messages={{ 'vi-VN': vietnamese }}>
      <Theme theme={themes[defaultThemeSlug]} mode="light">
        <App />
      </Theme>
    </InternationalizationProvider>
  </StrictMode>,
)
