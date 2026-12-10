export class ApiError extends Error {
  readonly status: number
  readonly issues: { field: string; message: string }[]
  constructor(message: string, status: number, issues: ApiError['issues'] = []) {
    super(message)
    this.status = status
    this.issues = issues
  }
}

export async function api<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const response = await fetch('/api' + path, {
    method,
    // Changes made from the board are recorded as the owner's in the task history.
    headers: data === undefined ? { 'X-Actor': 'me' } : { 'X-Actor': 'me', 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new ApiError(
      body.error ?? 'Không thể kết nối với VibeBoard.',
      response.status,
      Array.isArray(body.issues) ? body.issues : [],
    )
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
