import type { QuotaWindow } from '@vibeboard/contracts'
import { z } from 'zod'

const percent = z.number().min(0).max(100)
const epoch = z.number().int().positive().optional().nullable()
const codexWindow = z.object({
  usedPercent: percent,
  windowDurationMins: z.number().int().positive().optional().nullable(),
  resetsAt: epoch,
})
const codexLimit = z.object({
  limitId: z.string().nullish(),
  limitName: z.string().nullish(),
  primary: z.unknown().optional(),
  secondary: z.unknown().optional(),
})

function resetDate(value?: number | string | null) {
  if (value == null) return null
  const date = typeof value === 'number' ? new Date(value * 1000) : new Date(value)
  return Number.isFinite(date.getTime()) ? date.toISOString() : null
}

function duration(minutes: number | undefined | null, fallback: string) {
  if (!minutes) return fallback
  if (minutes % 1440 === 0) return minutes / 1440 + ' ngày'
  if (minutes % 60 === 0) return minutes / 60 + ' giờ'
  return minutes + ' phút'
}

export function codexWindows(input: unknown): QuotaWindow[] {
  const result = z.object({
    rateLimitsByLimitId: z.record(z.string(), z.unknown()).nullish(),
    rateLimits: z.unknown().optional(),
  }).safeParse(input)
  if (!result.success) return []
  const byId = Object.entries(result.data.rateLimitsByLimitId ?? {})
  const limits = byId.length ? byId : [['codex', result.data.rateLimits] as const]
  const windows: QuotaWindow[] = []
  for (const [id, value] of limits) {
    const limit = codexLimit.safeParse(value)
    if (!limit.success) continue
    const name = limit.data.limitName || ((limit.data.limitId || id) === 'codex' ? '' : limit.data.limitId || id)
    for (const key of ['primary', 'secondary'] as const) {
      const window = codexWindow.safeParse(limit.data[key])
      if (!window.success) continue
      const { usedPercent, windowDurationMins, resetsAt } = window.data
      const period = duration(windowDurationMins, key === 'primary' ? 'Hạn mức chính' : 'Hạn mức phụ')
      windows.push({ label: name ? name + ' · ' + period : period,
        unit: 'percent', remaining: 100 - usedPercent, resetsAt: resetDate(resetsAt) })
    }
  }
  return windows
}

const agyGroup = z.object({ name: z.string().min(1), buckets: z.array(z.unknown()) })
const agyBucket = z.object({
  name: z.string().min(1),
  window: z.string().nullish(),
  remaining_fraction: z.number().min(0).max(1).nullish(),
  remaining_amount: z.number().nonnegative().nullish(),
  disabled: z.boolean().optional(),
  reset_time: z.string().nullish(),
})
const agyPeriods: Record<string, string> = { daily: 'Ngày', weekly: 'Tuần', monthly: 'Tháng', five_hour: '5 giờ', session: 'Phiên' }

export function antigravityWindows(input: unknown): QuotaWindow[] {
  const result = z.object({ command: z.object({ name: z.literal('usage'), data: z.object({ groups: z.array(z.unknown()) }) }) }).safeParse(input)
  if (!result.success) return []
  const windows: QuotaWindow[] = []
  for (const item of result.data.command.data.groups) {
    const group = agyGroup.safeParse(item)
    if (!group.success) continue
    for (const value of group.data.buckets) {
      const bucket = agyBucket.safeParse(value)
      if (!bucket.success || bucket.data.disabled) continue
      const { name, window, remaining_fraction, remaining_amount, reset_time } = bucket.data
      const remaining = remaining_fraction != null ? remaining_fraction * 100 : remaining_amount
      if (remaining == null) continue
      const groupName = group.data.name === 'Gemini Models' ? 'Gemini' : group.data.name
      const label = groupName + ' · ' + (agyPeriods[window ?? ''] ?? name)
      windows.push({ label, unit: remaining_fraction != null ? 'percent' : 'count', remaining, resetsAt: resetDate(reset_time) })
    }
  }
  return windows
}

export function claudeWindows(input: unknown): QuotaWindow[] {
  const result = z.object({ five_hour: z.unknown().optional(), seven_day: z.unknown().optional() }).safeParse(input)
  if (!result.success) return []
  const windows: QuotaWindow[] = []
  for (const [key, label] of [['five_hour', '5 giờ'], ['seven_day', '7 ngày']] as const) {
    const window = z.object({ used_percentage: percent, resets_at: epoch }).safeParse(result.data[key])
    if (!window.success) continue
    windows.push({ label, remaining: 100 - window.data.used_percentage, unit: 'percent', resetsAt: resetDate(window.data.resets_at) })
  }
  return windows
}
