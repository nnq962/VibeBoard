import { useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { TrashIcon } from '@/icons'
import { messageOf } from '@/lib/api'
import { ActionError } from './ActionError'

/** A button, an icon unless `trigger` says otherwise, that deletes after the user confirms; the dialog stays open with the error if it fails. */
export function ConfirmDelete({
  label,
  question,
  trigger,
  onConfirm,
}: {
  /** Names the action and the dialog, e.g. "Xóa mốc 1.1". */
  label: string
  question: string
  /** Text of the button, in place of the icon. */
  trigger?: { text: string; disabled?: boolean }
  onConfirm: () => Promise<void>
}) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function confirm() {
    setBusy(true)
    setError('')
    try {
      await onConfirm()
      setOpen(false)
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next, details) => {
        if (busy) details.cancel()
        else {
          setOpen(next)
          setError('')
        }
      }}
    >
      <AlertDialogTrigger
        render={
          trigger ? (
            <Button variant="destructive" disabled={trigger.disabled} />
          ) : (
            <Button variant="destructive" size="icon-sm" className="bg-transparent dark:bg-transparent" />
          )
        }
        aria-label={trigger ? undefined : label}
        title={trigger ? undefined : label}
      >
        <TrashIcon />
        {trigger?.text}
      </AlertDialogTrigger>
      <AlertDialogContent initialFocus={cancelRef} inert={!open} aria-hidden={!open || undefined}>
        <AlertDialogHeader>
          <AlertDialogTitle>{label}</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">{question}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <ActionError title="Chưa xóa được" message={error} className="" />}
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef} disabled={busy}>
            Giữ lại
          </AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={busy} onClick={() => void confirm()}>
            {busy ? 'Đang xóa…' : 'Xác nhận xóa'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
