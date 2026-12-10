import { useEffect, useRef, useState } from 'react'
import type { ActivityEvent, Workspace } from '@vibeboard/contracts'
import { isAgent } from '@/components/app/ActorName'
import { statusNames } from '@/components/app/presentation'
import { toast } from '@/components/ui/toast'

const preferenceKey = 'vibeboard-desktop-alerts'
const deliveredKey = 'vibeboard-last-desktop-alert'

function supported() {
  return window.isSecureContext && typeof window.Notification === 'function'
}

function desktopEnabled() {
  try {
    return supported() && Notification.permission === 'granted' && localStorage.getItem(preferenceKey) === 'on'
  } catch {
    return false
  }
}

export function useDesktopAlerts() {
  const [enabled, setEnabled] = useState(desktopEnabled)
  useEffect(() => {
    const sync = () => setEnabled(desktopEnabled())
    window.addEventListener('storage', sync)
    window.addEventListener('focus', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('focus', sync)
    }
  }, [])
  async function toggle() {
    try {
      if (!enabled && Notification.permission !== 'granted') {
        const permission = Notification.permission === 'denied' ? 'denied' : await Notification.requestPermission()
        if (permission !== 'granted') {
          toast.add({
            type: 'info',
            title: 'Thông báo chỉ hiện trong VibeBoard',
            description: 'Để nhận ngoài tab, cho phép thông báo trong cài đặt trang của trình duyệt.',
          })
          return
        }
      }
      localStorage.setItem(preferenceKey, enabled ? 'off' : 'on')
      setEnabled(!enabled)
    } catch {
      toast.add({ type: 'info', title: 'Trình duyệt đang giới hạn thông báo ngoài tab.' })
    }
  }
  return { supported: supported(), enabled, toggle }
}

interface Notice {
  taskId: string
  title: string
  detail: string
}

function agentNotice(event: ActivityEvent): Notice | undefined {
  if (!isAgent(event.actor)) return
  const status = event.changes.find((change) => change.field === 'status')?.to
  let title: string
  if (status === 'review') title = 'đã gửi duyệt'
  else if (status && Object.hasOwn(statusNames, status)) title = '→ ' + statusNames[status as keyof typeof statusNames]
  else if (event.question) title = 'cần bạn trả lời'
  else if (event.kind === 'comment') title = 'có bình luận mới'
  else return
  return { taskId: event.taskId, title: event.taskId + ' ' + title, detail: event.actor + ' · ' + event.taskTitle }
}

function summary(notices: Notice[]) {
  return notices.length === 1
    ? { title: notices[0]!.title, description: notices[0]!.detail }
    : {
        title: notices.length + ' công việc có cập nhật từ Agent',
        description:
          notices
            .slice(0, 3)
            .map((notice) => notice.taskId)
            .join(', ') + (notices.length > 3 ? '…' : ''),
      }
}

function foreground() {
  return !document.hidden && document.hasFocus()
}

/** Watches the workspace across routes. Each task gets at most one line when the owner returns. */
export function useWorkspaceNotifications(workspace: Workspace | null, desktop: boolean) {
  const previous = useRef<{ eventId: number; handoffs: Map<string, string> } | null>(null)
  const pending = useRef(new Map<string, Notice>())

  useEffect(() => {
    function onReturn() {
      if (foreground() && pending.current.size) {
        toast.add({ type: 'info', ...summary([...pending.current.values()]) })
        pending.current.clear()
      }
    }
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('focus', onReturn)
    return () => {
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('focus', onReturn)
    }
  }, [])

  useEffect(() => {
    if (!workspace) return
    const before = previous.current
    const handoffs = new Map(workspace.handoffs.map((handoff) => [handoff.taskId, handoff.createdAt]))
    previous.current = { eventId: Math.max(before?.eventId ?? 0, workspace.activity[0]?.id ?? 0), handoffs }
    if (!before) return

    const fresh = new Map<string, Notice>()
    let latestUpdate = ''
    for (const event of workspace.activity.toReversed()) {
      if (event.id <= before.eventId) continue
      const notice = agentNotice(event)
      if (notice) {
        fresh.set(notice.taskId, notice)
        latestUpdate = event.createdAt + '/' + event.taskId + '/' + event.id
      }
    }
    // A busy workspace can exceed the 20-event activity window while this tab is asleep.
    for (const handoff of workspace.handoffs) {
      if (!isAgent(handoff.actor) || before.handoffs.get(handoff.taskId) === handoff.createdAt) continue
      const task = workspace.tasks.find((item) => item.id === handoff.taskId)
      if (task) {
        const handoffKey = handoff.createdAt + '/' + task.id
        if (handoffKey > latestUpdate) latestUpdate = handoffKey
        fresh.set(task.id, {
          taskId: task.id,
          title: task.id + ' đã gửi duyệt',
          detail: handoff.actor + ' · ' + task.title,
        })
      }
    }
    if (!fresh.size) return
    for (const [id, notice] of fresh) pending.current.set(id, notice)

    if (foreground()) {
      toast.add({ type: 'info', ...summary([...pending.current.values()]) })
      pending.current.clear()
    } else if (desktop && desktopEnabled()) {
      const { title, description } = summary([...fresh.values()])
      try {
        // Other open VibeBoard tabs poll the same workspace. The OS tag also coalesces simultaneous deliveries.
        if (localStorage.getItem(deliveredKey) === latestUpdate) return
        const message = new Notification(title, { body: description, tag: 'vibeboard-activity', icon: '/favicon.svg' })
        localStorage.setItem(deliveredKey, latestUpdate)
        message.addEventListener(
          'click',
          () => {
            window.focus()
            message.close()
          },
          { once: true },
        )
      } catch {
        // Some mobile browsers expose Notification but refuse its constructor. Keep the in-app summary.
      }
    }
  }, [workspace, desktop])
}
