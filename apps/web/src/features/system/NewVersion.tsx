import { MotionIcon } from '@/components/app/MotionIcon'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Button } from '@/components/ui/button'
import { version } from '../../../package.json'

/** Whether version `a` came out after `b`. */
function newer(a: string, b: string) {
  const [x, y] = [a, b].map((text) => text.split('.').map(Number))
  for (let i = 0; i < 3; i++) if (x![i] !== y![i]) return x![i]! > y![i]!
  return false
}

/** Shown when the board was updated while this page stayed open, which still runs the version it was opened with. */
export function NewVersion({ server }: { server?: string }) {
  if (!server || !newer(server, version)) return null
  const label = `Tải lại trang để dùng VibeBoard v${server}`
  return (
    <>
      <span role="status" className="sr-only">
        {label}
      </span>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="bg-amber-100 text-blue-800 hover:bg-amber-200 hover:text-blue-900 dark:bg-amber-950 dark:text-blue-200 dark:hover:bg-amber-900 dark:hover:text-blue-100 pointer-coarse:size-11"
            />
          }
          aria-label={label}
          onClick={() => window.location.reload()}
        >
          <MotionIcon name="refresh" mode="loop" className="size-5" />
        </TooltipTrigger>
        <TooltipContent side="bottom" align="end">
          {label}
        </TooltipContent>
      </Tooltip>
    </>
  )
}
