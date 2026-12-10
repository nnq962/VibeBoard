import { useEffect, useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

/**
 * Keeps a half-filled form from closing by mistake. While `dirty`, `requestClose` asks first ("Bỏ thay đổi chưa lưu?")
 * instead of calling `onClose`, and reloading or closing the tab gets the browser's own warning. Render `dialog` next to
 * the form, and give `requestClose` to every way out: the close button, Escape, a click outside and "Hủy".
 */
export function useDiscardGuard(dirty: boolean, onClose: () => void) {
  const [asking, setAsking] = useState(false)
  const keepRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const requestClose = () => (dirty ? setAsking(true) : onClose())

  const dialog = (
    <AlertDialog open={asking} onOpenChange={setAsking}>
      <AlertDialogContent initialFocus={keepRef} inert={!asking} aria-hidden={!asking || undefined}>
        <AlertDialogHeader>
          <AlertDialogTitle>Bỏ thay đổi chưa lưu?</AlertDialogTitle>
          <AlertDialogDescription>Những gì bạn vừa nhập sẽ mất nếu đóng bây giờ.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel ref={keepRef}>Tiếp tục sửa</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              setAsking(false)
              onClose()
            }}
          >
            Bỏ thay đổi
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )

  return { requestClose, dialog }
}
