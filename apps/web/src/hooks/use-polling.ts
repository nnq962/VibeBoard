import { useEffect } from 'react'

/**
 * Runs `load` now, every `interval` ms while the tab is visible, and when the tab becomes visible or focused again.
 * A change of `refreshKey` triggers an extra immediate load.
 */
export function usePolling(
  load: () => void,
  { interval = 4000, refreshKey }: { interval?: number; refreshKey?: unknown } = {},
) {
  useEffect(() => {
    load()
    const sync = () => {
      if (!document.hidden) load()
    }
    const timer = window.setInterval(sync, interval)
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('focus', sync)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('focus', sync)
    }
  }, [load, interval, refreshKey])
}
