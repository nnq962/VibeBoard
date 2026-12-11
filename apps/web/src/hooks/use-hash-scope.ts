import { useEffect, useEffectEvent, useState } from 'react'

/** The part of the URL after `#` (a project id, `review` or `all`), kept in sync with back/forward navigation. */
export function useHashScope(onChange: () => void) {
  const [scope, setScope] = useState(() => location.hash.slice(1))
  const changed = useEffectEvent(onChange)

  useEffect(() => {
    function handleHash() {
      setScope(location.hash.slice(1))
      changed()
    }
    window.addEventListener('hashchange', handleHash)
    window.addEventListener('popstate', handleHash)
    return () => {
      window.removeEventListener('popstate', handleHash)
      window.removeEventListener('hashchange', handleHash)
    }
  }, [])

  function navigate(next: string) {
    setScope(next)
    onChange()
    location.hash = next
  }
  return { scope, navigate }
}
