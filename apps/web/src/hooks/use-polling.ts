import { useEffect } from 'react'

/**
 * Runs `load` now, every `interval` ms while the tab is visible, and when the tab becomes visible or focused again.
 * A change of `refreshKey` triggers an extra immediate load.
 */
export function usePolling(
  load: () => void,
  {
    interval = 4000,
    refreshKey,
    background = false,
  }: { interval?: number; refreshKey?: unknown; background?: boolean } = {},
) {
  useEffect(() => {
    load()
    const sync = () => {
      if (!document.hidden) load()
    }
    let timer: number
    const schedule = () => {
      window.clearInterval(timer)
      if (!document.hidden || background)
        timer = window.setInterval(load, document.hidden ? Math.max(15000, interval) : interval)
    }
    const visibility = () => {
      schedule()
      sync()
    }
    schedule()
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('focus', sync)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('focus', sync)
    }
  }, [load, interval, refreshKey, background])
}
