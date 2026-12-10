import { useCallback, useRef, useState } from 'react'
import type { Status, Task, Workspace } from '@vibeboard/contracts'
import { api, messageOf } from '@/lib/api'
import { usePolling } from './use-polling'

/** The rank the server gives a task placed before `before` in `status` (see rankBefore in the API store). */
function rankFor(tasks: Task[], id: string, status: Status, before: string | null) {
  const lane = tasks.filter((task) => task.status === status && task.id !== id).map((task) => task.rank)
  if (before === null) return lane.length ? Math.max(...lane) + 1 : 0
  const target = tasks.find((task) => task.id === before)?.rank ?? 0
  const lower = lane.filter((rank) => rank < target)
  return lower.length ? (Math.max(...lower) + target) / 2 : target - 1
}

/** All projects and tasks, refreshed in the background, plus optimistic status moves for the Kanban board. */
export function useWorkspace(background: boolean) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [moves, setMoves] = useState<ReadonlyMap<string, { status: Status; rank: number; version: number }>>(new Map())
  const [connectionError, setConnectionError] = useState('')
  const [syncedAt, setSyncedAt] = useState<Date>()
  // Failed reads in a row, so a single dropped poll can be told apart from a board that is down.
  const [failures, setFailures] = useState(0)
  // Only the newest read may update state, so a slow response cannot undo a later one.
  const latest = useRef(0)
  const refresh = useCallback(async () => {
    const sequence = ++latest.current
    try {
      const data = await api<Workspace>('/workspace')
      if (sequence === latest.current) {
        setWorkspace(data)
        setConnectionError('')
        setSyncedAt(new Date())
        setFailures(0)
      }
    } catch (error) {
      if (sequence === latest.current) {
        setConnectionError(messageOf(error))
        setFailures((count) => count + 1)
      }
    }
  }, [])
  usePolling(refresh, { background })

  /**
   * Moves a card to `status`, right before `before` in that lane or last with null. The card shows there at once, with
   * the rank the server will give it, and goes back if the server refuses.
   */
  async function moveTask(task: Task, status: Status, before: string | null) {
    setMoves((current) =>
      new Map(current).set(task.id, {
        status,
        rank: rankFor(workspace?.tasks ?? [], task.id, status, before),
        version: task.version,
      }),
    )
    try {
      const saved = await api<Task>('/tasks/' + task.id, 'PATCH', {
        ...(status === task.status ? {} : { status }),
        placeBefore: before,
        expectedVersion: task.version,
      })
      // A workspace read started before this write may still return the old version.
      latest.current++
      setWorkspace(
        (current) =>
          current && {
            ...current,
            tasks: current.tasks.map((item) => (item.id === saved.id && item.version <= saved.version ? saved : item)),
          },
      )
    } finally {
      setMoves((current) => {
        const next = new Map(current)
        next.delete(task.id)
        return next
      })
    }
  }

  const visible =
    workspace && moves.size
      ? {
          ...workspace,
          tasks: workspace.tasks.map((task) => {
            const move = moves.get(task.id)
            return move?.version === task.version ? { ...task, status: move.status, rank: move.rank } : task
          }),
        }
      : workspace
  return { workspace: visible, refresh, connectionError, failures, syncedAt, moveTask, moves }
}
