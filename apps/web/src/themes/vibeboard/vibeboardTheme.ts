import { neutralTheme } from '@astryxdesign/theme-neutral/built'
import { defineTheme } from '@astryxdesign/core/theme'

export const vibeboardTheme = defineTheme({
  name: 'vibeboard',
  extends: neutralTheme,
  typography: {
    body: { family: 'Inter Variable', fallbacks: 'system-ui, sans-serif' },
    heading: { family: 'Inter Variable', fallbacks: 'system-ui, sans-serif' },
  },
  tokens: {
    '--color-accent': '#6653ce',
    '--color-text-accent': '#5141ac',
    '--color-icon-accent': '#6653ce',
    '--color-accent-muted': '#ece9fb',
    '--color-on-accent': '#ffffff',
    '--color-text-primary': '#262735',
    '--color-text-secondary': '#606576',
    '--color-background-body': '#ffffff',
    '--color-background-muted': '#f6f6fa',
    '--color-border': '#e4e5eb',
    '--color-border-emphasized': '#d6d6df',
    '--color-border-control': '#b6b8c7',
    '--color-success': '#288368',
    '--color-error': '#aa3a46',
  },
  localTokens: {
    '--astryx-theme-vibeboard-hero-start': '#282437',
    '--astryx-theme-vibeboard-hero-end': '#524578',
    '--astryx-theme-vibeboard-lilac': '#c7bbff',
    '--astryx-theme-vibeboard-slate': '#666c80',
    '--astryx-theme-vibeboard-blue': '#4777bd',
    '--astryx-theme-vibeboard-amber': '#9c691d',
    '--astryx-theme-vibeboard-green': '#34826c',
    '--astryx-theme-vibeboard-rose': '#ae546d',
  },
})
