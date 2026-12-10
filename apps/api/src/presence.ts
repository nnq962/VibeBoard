import type { AgentSession } from '@vibeboard/contracts'

interface Beat {
  sessionId: string
  client: string
  cwd: string
}

/**
 * Agent sessions announced by MCP heartbeats. Kept in memory only: after a restart the next beat brings them back.
 * A session is dropped once it has not reported for `ttlMs`.
 */
export function createPresence(ttlMs: number, now = () => Date.now()) {
  const sessions = new Map<string, AgentSession & { seen: number }>()
  const startedAt = now()

  function prune() {
    const cutoff = now() - ttlMs
    for (const [id, session] of sessions) if (session.seen < cutoff) sessions.delete(id)
  }

  return {
    beat({ sessionId, client, cwd }: Beat, actor: string): AgentSession {
      const time = now()
      const stamp = new Date(time).toISOString()
      const previous = sessions.get(sessionId)
      const session = {
        sessionId,
        actor,
        client,
        cwd,
        connectedAt: previous?.connectedAt ?? stamp,
        lastSeen: stamp,
        seen: time,
      }
      sessions.set(sessionId, session)
      const { seen: _seen, ...visible } = session
      return visible
    },
    leave(sessionId: string) {
      sessions.delete(sessionId)
    },
    /** Whether a session may still be working. Just after a restart every session gets the time to report again. */
    isLive(sessionId: string) {
      prune()
      return sessions.has(sessionId) || now() - startedAt < ttlMs
    },
    list(): AgentSession[] {
      prune()
      return [...sessions.values()]
        .toSorted((a, b) => a.connectedAt.localeCompare(b.connectedAt))
        .map(({ seen: _seen, ...visible }) => visible)
    },
  }
}
