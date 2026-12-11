import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'

/** Anchor every request to discard a draft to its cancel button. Keep the form mounted and restore focus when editing resumes. */
export function useDiscardGuard(
  dirty: boolean,
  onClose: () => void,
  formRef: RefObject<HTMLFormElement | null>,
  busy: boolean,
  additionalFocus?: RefObject<HTMLElement | null>,
) {
  const [asking, setAsking] = useState(false)
  const discard = useRef(false)
  const afterDiscard = useRef<(() => void) | null>(null)
  const [popup, setPopup] = useState<HTMLDivElement | null>(null)
  const deciding = asking || popup !== null
  const triggerId = useId()
  const keep = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // Animate UI keeps its portal mounted through the exit. A detached popup is the completion
  // signal even when motion is reduced or its tempo changes.
  useLayoutEffect(() => {
    if (deciding) return
    if (discard.current) {
      discard.current = false
      afterDiscard.current?.()
    } else returnTo.current?.focus()
    afterDiscard.current = null
    returnTo.current = null
  }, [deciding, onClose])

  function requestClose(reason?: string, action = onClose) {
    if (busy) return
    if (deciding) {
      if (asking && reason === 'escape-key') setAsking(false)
      return
    }
    if (!dirty) return action()
    afterDiscard.current = action
    const active = document.activeElement
    const extra = additionalFocus?.current
    returnTo.current =
      active instanceof HTMLElement && formRef.current?.contains(active)
        ? active
        : extra?.isConnected
          ? extra
          : (formRef.current?.querySelector<HTMLElement>('[data-initial-focus]') ?? null)
    setAsking(true)
  }

  const cancelButton = (
    <Popover
      open={asking}
      triggerId={triggerId}
      onOpenChange={(next) => {
        if (next) requestClose()
        else if (asking) setAsking(false)
      }}
    >
      <PopoverTrigger
        id={triggerId}
        disabled={busy || (!asking && deciding)}
        render={<Button type="button" variant="outline" className="aria-expanded:bg-muted" />}
      >
        Hủy
      </PopoverTrigger>
      <PopoverContent
        ref={setPopup}
        side="top"
        sideOffset={8}
        initialFocus={keep}
        finalFocus={false}
        inert={!asking}
        aria-hidden={!asking || undefined}
        className="w-64 max-w-[calc(100vw-1rem)] gap-3.5 rounded-xl p-3.5 shadow-lg"
      >
        <PopoverTitle className="font-semibold">Bỏ thay đổi chưa lưu?</PopoverTitle>
        <div className="grid grid-cols-2 gap-2">
          <Button ref={keep} type="button" variant="outline" className="min-h-9" onClick={() => setAsking(false)}>
            Tiếp tục sửa
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="min-h-9"
            onClick={() => {
              discard.current = true
              setAsking(false)
            }}
          >
            Bỏ thay đổi
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )

  return { requestClose, deciding, cancelButton }
}
