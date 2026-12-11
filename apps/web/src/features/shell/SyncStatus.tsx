import { useState } from 'react'
import { MotionIcon } from '@/components/app/MotionIcon'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { clockTime } from '@/lib/time'

export function SyncStatus({
  syncedAt,
  error,
  onRetry,
}: {
  syncedAt?: Date
  error: string
  onRetry: () => Promise<void>
}) {
  const [retrying, setRetrying] = useState(false)
  const pending = retrying || (!syncedAt && !error)
  const icon = pending ? 'cloudRefresh' : error ? 'cloudError' : 'cloudCheck'
  const label = pending
    ? 'Đang đồng bộ'
    : error
      ? 'Mất kết nối. ' + error + ' Bấm để thử lại.'
      : 'Đã đồng bộ. Bấm để làm mới.'
  const hint = !pending && !error && syncedAt ? 'Đã đồng bộ lúc ' + clockTime(syncedAt) + '. Bấm để làm mới.' : label
  async function retry() {
    if (pending) return
    setRetrying(true)
    try {
      await onRetry()
    } finally {
      setRetrying(false)
    }
  }
  return (
    <span role="status">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className={`pointer-coarse:size-11 ${error && !pending ? 'text-destructive' : 'text-muted-foreground'}`}
            />
          }
          aria-label={label}
          aria-disabled={pending || undefined}
          onClick={retry}
        >
          <MotionIcon name={icon} mode={pending ? 'loop' : 'once'} replay={syncedAt} className="size-5" />
        </TooltipTrigger>
        <TooltipContent side="bottom" align="end" className="max-w-72 wrap-anywhere">
          {hint}
        </TooltipContent>
      </Tooltip>
    </span>
  )
}
