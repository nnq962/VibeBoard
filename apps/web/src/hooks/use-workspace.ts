import { useCallback, useRef, useState } from 'react'
import type { Status, Task, Workspace } from '@vibeboard/contracts'
import { api, messageOf } from '@/lib/api'
import { usePolling } from './use-polling'

/** All projects and tasks, refreshed in the background, plus optimistic status moves for the Kanban board. */
export function useWorkspace() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [moves, setMoves] = useState<ReadonlyMap<string, { status: Status; version: number }>>(new Map())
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
  usePolling(refresh)

  async function moveTask(task: Task, status: Status) {
    setMoves((current) => new Map(current).set(task.id, { status, version: task.version }))
    try {
      const saved = await api<Task>('/tasks/' + task.id, 'PATCH', { status, expectedVersion: task.version })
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
            return move?.version === task.version ? { ...task, status: move.status } : task
          }),
        }
      : workspace
  return { workspace: visible, refresh, connectionError, failures, syncedAt, moveTask, moves }
}
