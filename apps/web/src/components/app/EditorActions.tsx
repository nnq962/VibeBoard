import { useRef, type ReactNode } from 'react'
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
import { ActionError } from './ActionError'

export interface DeleteAction {
  label: string
  question: string
  onConfirm: () => void
}

/** Footer of an editor form: optional delete with confirmation, Cancel and the submit button for `formId`. */
export function EditorActions({
  formId,
  saveLabel,
  cancelButton,
  deciding,
  busy,
  disabled,
  deletion,
  error,
  confirming,
  setConfirming,
}: {
  formId: string
  saveLabel: string
  cancelButton: ReactNode
  deciding: boolean
  busy: boolean
  disabled?: boolean
  deletion?: DeleteAction
  error: string
  confirming: boolean
  setConfirming: (value: boolean) => void
}) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  return (
    <div className="action-row">
      {deletion && (
        <AlertDialog
          open={confirming}
          onOpenChange={(open, details) => {
            if (busy) details.cancel()
            else setConfirming(open)
          }}
        >
          <AlertDialogTrigger
            render={<Button variant="destructive" size="icon" className="mr-auto bg-transparent dark:bg-transparent" />}
            aria-label={deletion.label}
            title={deletion.label}
            disabled={busy || deciding}
          >
            <TrashIcon />
          </AlertDialogTrigger>
          <AlertDialogContent
            initialFocus={cancelRef}
            inert={!confirming}
            aria-hidden={!confirming || undefined}
            className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col overflow-y-auto overscroll-contain"
          >
            <AlertDialogHeader className="shrink-0">
              <AlertDialogTitle>{deletion.label}</AlertDialogTitle>
              <AlertDialogDescription className="wrap-anywhere">{deletion.question}</AlertDialogDescription>
            </AlertDialogHeader>
            {error && (
              <ActionError
                title="Chưa xóa được"
                message={error}
                className="min-h-0 overflow-y-auto overscroll-contain"
              />
            )}
            <AlertDialogFooter className="shrink-0">
              <AlertDialogCancel ref={cancelRef} disabled={busy}>
                Giữ lại
              </AlertDialogCancel>
              <AlertDialogAction variant="destructive" disabled={busy} onClick={deletion.onConfirm}>
                {busy ? 'Đang xóa…' : 'Xác nhận xóa'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {cancelButton}
      <Button type="submit" form={formId} disabled={busy || disabled || deciding}>
        {busy ? 'Đang lưu…' : saveLabel}
      </Button>
    </div>
  )
}
