import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { DocsIcon } from '@/icons'

/** Swap the editor's actions in place when closing a draft. Keep the form mounted and restore focus when editing resumes. */
export function useDiscardGuard(dirty: boolean, onClose: () => void, formRef: RefObject<HTMLFormElement | null>) {
  const [asking, setAsking] = useState(false)
  const heading = useId()
  const keep = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  useLayoutEffect(() => {
    if (asking) keep.current?.focus({ preventScroll: true })
    else if (returnTo.current) {
      returnTo.current.focus()
      returnTo.current = null
    }
  }, [asking])

  function requestClose(reason?: string) {
    if (asking) {
      if (reason === 'escape-key') setAsking(false)
      return
    }
    if (!dirty) return onClose()
    const active = document.activeElement
    returnTo.current =
      active instanceof HTMLElement && formRef.current?.contains(active)
        ? active
        : (formRef.current?.querySelector<HTMLElement>('[data-initial-focus]') ?? null)
    setAsking(true)
  }

  const confirmation = asking && (
    <div role="group" aria-labelledby={heading} className="@container w-full">
      <div className="flex flex-col gap-3 @min-[30rem]:flex-row @min-[30rem]:items-center @min-[30rem]:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300">
            <DocsIcon className="size-4" />
          </span>
          <p id={heading} className="text-sm font-medium text-foreground">
            Bỏ thay đổi chưa lưu?
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 @min-[30rem]:flex">
          <Button ref={keep} type="button" className="min-h-10" onClick={() => setAsking(false)}>
            Tiếp tục sửa
          </Button>
          <Button type="button" variant="outline" className="min-h-10 text-destructive" onClick={onClose}>
            Bỏ thay đổi
          </Button>
        </div>
      </div>
    </div>
  )

  return { requestClose, asking, confirmation }
}
