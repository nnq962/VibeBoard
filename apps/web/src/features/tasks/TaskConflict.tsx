import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ErrorIcon } from '@/icons'

/** Shown when the open task was deleted or changed by someone else since it was opened. */
export function TaskConflict({ deleted, onReload }: { deleted: boolean; onReload: () => void }) {
  return (
    <Alert role="status">
      <ErrorIcon />
      <AlertTitle>{deleted ? 'Công việc này đã được xóa.' : 'Công việc vừa được cập nhật.'}</AlertTitle>
      {!deleted && (
        <AlertDescription className="grid justify-items-start gap-2">
          <p>Nạp lại để xem phiên bản mới nhất.</p>
          <Button size="sm" variant="outline" onClick={onReload}>
            Nạp bản mới nhất
          </Button>
        </AlertDescription>
      )}
    </Alert>
  )
}
