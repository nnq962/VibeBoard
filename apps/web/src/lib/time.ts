const relative = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' })
const clock = new Intl.DateTimeFormat('vi', { timeStyle: 'medium' })

/** "vừa xong", "5 phút trước", "2 giờ trước", "hôm qua"… */
export function timeAgo(iso: string, now = Date.now()) {
  const seconds = Math.round((Date.parse(iso) - now) / 1000)
  if (seconds > -45) return 'vừa xong'
  const minutes = Math.round(seconds / 60)
  if (minutes > -60) return relative.format(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (hours > -24) return relative.format(hours, 'hour')
  return relative.format(Math.round(hours / 24), 'day')
}

export function clockTime(date: Date) {
  return clock.format(date)
}

/** Today on this computer's calendar, YYYY-MM-DD (not UTC: a task due today is not late at 7 a.m.). */
export function localToday(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Past its due day and not done. A done task is never overdue. */
export function isOverdue(task: { dueDate: string | null; status: string }, today = localToday()) {
  return task.dueDate !== null && task.status !== 'done' && task.dueDate < today
}

const dayMonth = new Intl.DateTimeFormat('vi', { day: 'numeric', month: 'numeric', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('vi', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' })

/** "24/12" this year, "5/1/2027" another year. */
export function shortDate(day: string, today = localToday()) {
  const date = new Date(day + 'T00:00:00Z')
  return (day.slice(0, 4) === today.slice(0, 4) ? dayMonth : fullDate).format(date)
}
