import { Alert, AlertDescription } from '@/components/ui/alert'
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
  return (
    <Alert className="mb-4">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p role="status">VibeBoard đã cập nhật lên v{server}. Tải lại trang để dùng bản mới.</p>
        <Button size="sm" variant="outline" onClick={() => window.location.reload()}>
          Tải lại
        </Button>
      </AlertDescription>
    </Alert>
  )
}
