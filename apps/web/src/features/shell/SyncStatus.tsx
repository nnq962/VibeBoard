import { Button } from '@/components/ui/button'
import { MotionIcon } from '@/components/app/MotionIcon'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ErrorIcon } from '@/icons'
import { clockTime } from '@/lib/time'

/** Whether the board is up to date with the server. Clicking it refreshes now. */
export function SyncStatus({ syncedAt, error, onRetry }: { syncedAt?: Date; error: string; onRetry: () => void }) {
  if (!syncedAt && !error) return null
  if (error)
    return (
      <span role="status">
        <Tooltip>
          <TooltipTrigger
            render={<Button variant="ghost" size="sm" className="gap-1.5 px-2 text-destructive" onClick={onRetry} />}
            aria-label={'Mất kết nối. ' + error + ' Bấm để thử lại.'}
          >
            <ErrorIcon className="size-4" />
            <span className="hidden lg:inline">Mất kết nối</span>
          </TooltipTrigger>
          <TooltipContent side="bottom" align="end" className="max-w-72">
            {error} Bấm để thử lại.
          </TooltipContent>
        </Tooltip>
      </span>
    )
  return (
    <span role="status">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 px-2 text-xs text-muted-foreground"
              onClick={onRetry}
            />
          }
          aria-label="Đã đồng bộ. Bấm để làm mới."
        >
          <MotionIcon name="cloudRefresh" mode="hover" className="size-4" />
          <span className="hidden lg:inline">Đã đồng bộ</span>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="end">
          Cập nhật lúc {clockTime(syncedAt!)}. Bấm để làm mới.
        </TooltipContent>
      </Tooltip>
    </span>
  )
}
