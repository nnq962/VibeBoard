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
