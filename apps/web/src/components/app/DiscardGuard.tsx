import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { DocsIcon } from '@/icons'

/** Anchor every request to discard a draft to its cancel button. Keep the form mounted and restore focus when editing resumes. */
export function useDiscardGuard(
  dirty: boolean,
  onClose: () => void,
  formRef: RefObject<HTMLFormElement | null>,
  busy: boolean,
) {
  const [asking, setAsking] = useState(false)
  const triggerId = useId()
  const keep = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  useLayoutEffect(() => {
    if (!asking && returnTo.current) {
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

  const cancelButton = (
    <Popover
      open={asking}
      triggerId={triggerId}
      onOpenChange={(next) => {
        if (next) requestClose()
        else setAsking(false)
      }}
    >
      <PopoverTrigger
        id={triggerId}
        disabled={busy}
        render={<Button type="button" variant="outline" className="aria-expanded:bg-muted" />}
      >
        Hủy
      </PopoverTrigger>
      <PopoverContent
        side="top"
        sideOffset={8}
        initialFocus={keep}
        finalFocus={false}
        inert={!asking}
        aria-hidden={!asking || undefined}
        className="w-64 max-w-[calc(100vw-1rem)] gap-3.5 rounded-xl p-3.5 shadow-lg"
      >
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-amber-500/10 text-amber-800 dark:text-amber-300">
            <DocsIcon className="size-4" />
          </span>
          <PopoverTitle className="font-semibold">Bỏ thay đổi chưa lưu?</PopoverTitle>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button ref={keep} type="button" variant="outline" className="min-h-9" onClick={() => setAsking(false)}>
            Tiếp tục sửa
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="min-h-9"
            onClick={() => {
              returnTo.current = null
              setAsking(false)
              onClose()
            }}
          >
            Bỏ thay đổi
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )

  return { requestClose, asking, cancelButton }
}
