import { randomUUID } from 'node:crypto'
import { agentHeartbeatSeconds } from '@vibeboard/contracts'
import type { createClient } from './client.ts'

/**
 * Tells the board this Agent session is open, so the board can show who is connected and where.
 * Beats are best effort: a board that is not running simply misses them.
 */
export function startPresence(
  http: ReturnType<typeof createClient>,
  {
    cwd,
    clientName,
    interval = agentHeartbeatSeconds * 1000,
  }: { cwd: string; clientName: () => string; interval?: number },
) {
  const sessionId = randomUUID()
  const beat = () =>
    http.call('/agents/heartbeat', 'POST', { sessionId, client: clientName(), cwd }).then(
      () => true,
      () => false,
    )
  const timer = setInterval(beat, interval)
  // The heartbeat alone must not keep the process alive once the Agent tool closes stdin.
  timer.unref()
  return {
    sessionId,
    beat,
    async stop() {
      clearInterval(timer)
      await http.call('/agents/' + sessionId, 'DELETE').catch(() => undefined)
    },
  }
}
