import { useLayoutEffect } from 'react'
import { useToastManager } from '@/components/ui/toast'

/** Own the expiry clock so switching windows counts towards the same five-second lifetime. */
export function ToastLifetime() {
  const { toasts, close } = useToastManager()
  return toasts.map(({ id, timeout = 5000, type, transitionStatus, updateKey }) =>
    timeout > 0 && type !== 'loading' && transitionStatus !== 'ending' ? (
      <Expiry key={id + ':' + updateKey} id={id} duration={timeout} close={close} />
    ) : null,
  )
}

function Expiry({ id, duration, close }: { id: string; duration: number; close: (id: string) => void }) {
  useLayoutEffect(() => {
    const viewport = document.querySelector<HTMLElement>('[data-slot="toast-viewport"]')
    let remaining = duration
    let deadline: number | undefined
    let timer: number | undefined

    function sync() {
      window.clearTimeout(timer)
      const now = Date.now()
      if (deadline !== undefined) remaining = deadline - now
      if (remaining <= 0) {
        close(id)
        return
      }

      // Base UI expands the stack for hover, touch and keyboard reading. Those pauses only apply in the foreground.
      if (!document.hidden && document.hasFocus() && viewport?.hasAttribute('data-expanded')) {
        deadline = undefined
      } else {
        deadline = now + remaining
        timer = window.setTimeout(sync, remaining)
      }
    }

    const observer = new MutationObserver(sync)
    if (viewport) observer.observe(viewport, { attributes: true, attributeFilter: ['data-expanded'] })
    window.addEventListener('blur', sync)
    window.addEventListener('focus', sync)
    window.addEventListener('pageshow', sync)
    document.addEventListener('visibilitychange', sync)
    sync()
    return () => {
      window.clearTimeout(timer)
      observer.disconnect()
      window.removeEventListener('blur', sync)
      window.removeEventListener('focus', sync)
      window.removeEventListener('pageshow', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [id, duration, close])

  return null
}
