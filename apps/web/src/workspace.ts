import { useCallback, useEffect, useRef, useState } from 'react'
import type { Workspace } from '@vibeboard/contracts'

export class ApiError extends Error {
  readonly status: number
  readonly issues: { field: string; message: string }[]
  constructor(message: string, status: number, issues: ApiError['issues'] = []) {
    super(message)
    this.status = status
    this.issues = issues
  }
}

export async function api<T>(path: string, method = 'GET', data?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api' + path, {
    method,
    signal,
    headers: data === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new ApiError(body.error ?? 'Không thể kết nối với VibeBoard.', response.status, Array.isArray(body.issues) ? body.issues : [])
  }
  return response.status === 204 ? (undefined as T) : response.json()
}

export function messageOf(error: unknown) {
  return error instanceof TypeError
    ? 'Mất kết nối với máy chủ. Hãy thử lại.'
    : error instanceof Error
      ? error.message
      : 'Không thể lưu thay đổi.'
}

export function useWorkspace() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [connectionError, setConnectionError] = useState('')
  const latest = useRef(0)
  const refresh = useCallback(async () => {
    const sequence = ++latest.current
    try {
      const data = await api<Workspace>('/workspace')
      if (sequence === latest.current) {
        setWorkspace(data)
        setConnectionError('')
      }
    } catch (error) {
      if (sequence === latest.current) setConnectionError(messageOf(error))
    }
  }, [])

  useEffect(() => {
    void refresh()
    const sync = () => {
      if (!document.hidden) void refresh()
    }
    const timer = window.setInterval(sync, 4000)
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('focus', sync)
    return () => {
      latest.current++
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('focus', sync)
    }
  }, [refresh])

  return { workspace, refresh, connectionError }
}
