import { useLayoutEffect, useId, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Collapsible } from '@animate-ui/react/primitives/base-ui/collapsible'
import { AutoHeight } from '@animate-ui/react/primitives/effects/auto-height'
import { ReducedMotionConfig, spring, transition, useTempoTransition } from '@animate-ui/react/utils/motion'
import { priorities, taskLimits, type Handoff, type Project, type Question, type Task } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { ActorName } from '@/components/app/ActorName'
import { Textarea } from '@/components/app/form-fields'
import { PriorityTag, ProjectMark, QuestionTag } from '@/components/app/presentation'
import { CopyRichText, RichText } from '@/components/app/RichText'
import { Button } from '@/components/ui/button'
import { CheckIcon, LowIcon } from '@/icons'
import { ApiError, messageOf } from '@/lib/api'
import { timeAgo } from '@/lib/time'
import { cn } from '@/lib/utils'
import { answerQuestion, approveTask, reasonError, returnTask } from './review-actions'

/**
 * Result or verify steps as Markdown, cut to about eight lines with a fade; "Xem đầy đủ" opens the task for the rest.
 * Copy takes the whole text whatever is shown.
 */
function InboxText({
  title,
  text,
  empty,
  onMore,
  collapsible = false,
}: {
  title: string
  text: string
  empty?: string
  collapsible?: boolean
  onMore: (trigger: HTMLElement | null) => void
}) {
  const rendered = useRef<HTMLDivElement>(null)
  const [clipped, setClipped] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const visible = !collapsible || expanded
  useLayoutEffect(() => {
    const element = rendered.current
    if (!element) return
    const measure = () => setClipped(element.scrollHeight > element.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [text, visible])
  const filled = text.trim()
  const copy = filled && visible && (
    <CopyRichText source={text} rendered={rendered} label={'Sao chép ' + title.toLowerCase()} />
  )
  const body = filled ? (
    <>
      <RichText
        ref={rendered}
        text={text}
        className={cn('max-h-48 overflow-hidden', clipped && 'mask-[linear-gradient(to_bottom,black_75%,transparent)]')}
      />
      {clipped && (
        <button
          type="button"
          className="rounded text-xs font-medium underline-offset-2 hover:underline"
          onClick={(event) => onMore(event.currentTarget)}
        >
          Xem đầy đủ
        </button>
      )}
    </>
  ) : (
    <p className="text-muted-foreground">{empty}</p>
  )
  if (!collapsible)
    return (
      <section className="grid gap-1">
        <div className="flex min-h-6 items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">{title}</p>
          {copy}
        </div>
        <div>{body}</div>
      </section>
    )

  return (
    // No gap on the root: the space above the text lives inside the panel, so it grows and shrinks with it instead of
    // appearing and vanishing in one frame when the panel mounts and unmounts.
    <Collapsible.Root open={expanded} onOpenChange={setExpanded} render={<section />} className="grid min-w-0">
      <div className="flex items-center justify-between gap-2">
        <Collapsible.Trigger className="group flex min-h-8 flex-1 items-center gap-2 rounded text-left text-xs font-medium hover:text-foreground">
          <LowIcon className="size-3.5 group-aria-expanded:rotate-180 motion-safe:transition-transform motion-safe:duration-350" />
          {title}
        </Collapsible.Trigger>
        {copy}
      </div>
      <Collapsible.Panel className="-mx-1">
        <div className="px-1 pt-1 pb-1">{body}</div>
      </Collapsible.Panel>
    </Collapsible.Root>
  )
}

// Hand-offs in the same millisecond fall back to task number order: VB-2 before VB-10.
const taskIds = new Intl.Collator('en', { numeric: true })

interface ItemActions {
  onOpen: (task: Task, trigger: HTMLElement | null) => void
  /** Called after an approval or return succeeded, with the message to show. */
  onSettled: (message: string) => Promise<void>
  /** Called when the task changed elsewhere, so the inbox can reload it. */
  onStale: () => void
}

/**
 * An item about to leave can't be tabbed to and hands the focus to a neighbor, or to the workspace when it was the last.
 * `hadFocus` is read before the action disabled its buttons, which drops the focus to the page.
 */
function leave(item: HTMLElement | null | undefined, hadFocus: boolean) {
  if (!item) return
  const next = (item.nextElementSibling ?? item.previousElementSibling) as HTMLElement | null
  if (hadFocus || item.contains(document.activeElement))
    (next?.querySelector<HTMLElement>('button') ?? document.getElementById('workspace-content'))?.focus()
  item.inert = true
}

function ReviewItem({
  task,
  project,
  handoff,
  onOpen,
  onSettled,
  onStale,
}: ItemActions & { task: Task; project?: Project; handoff?: Handoff }) {
  const titleId = useId()
  const ref = useRef<HTMLElement>(null)
  const [returning, setReturning] = useState(false)
  // AutoHeight measures from 0 on mount and would grow the buttons in after the rest of the item; it only animates
  // once the owner opens the return form, when the height really changes.
  const [heightMoves, setHeightMoves] = useState(false)
  const [reason, setReason] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'' | 'approve' | 'return'>('')
  // Without a hand-off (a task created in review) only the latest edit is known, so say "updated" rather than "sent".
  const submitter = handoff?.actor ?? (task.updatedBy === 'vibeboard' ? '' : task.updatedBy)
  const submittedAt = handoff?.createdAt ?? task.updatedAt

  async function run(kind: 'approve' | 'return', action: () => Promise<unknown>, message: string) {
    const hadFocus = Boolean(ref.current?.contains(document.activeElement))
    setBusy(kind)
    setError('')
    try {
      await action()
      leave(ref.current?.closest('li'), hadFocus)
      await onSettled(message)
    } catch (err) {
      setError(messageOf(err))
      setBusy('')
      if (err instanceof ApiError && err.status === 409) onStale()
    }
  }
  function sendBack(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const message = reasonError(reason, taskLimits.comment)
    setFieldError(message)
    if (!message)
      void run('return', () => returnTask(task, reason.trim()), 'Đã trả ' + task.id + ' về Đang làm kèm góp ý.')
  }

  return (
    <article
      ref={ref}
      aria-labelledby={titleId}
      aria-busy={!!busy}
      className="grid gap-3 rounded-xl border bg-card p-4"
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
        <span className="font-mono">{task.id}</span>
        {project && (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <ProjectMark color={project.color} className="size-4 [&_svg]:size-3!" />
            <span className="truncate">{project.name}</span>
          </span>
        )}
        {task.priority !== 'normal' && <PriorityTag priority={task.priority} />}
        <span className="ml-auto inline-flex min-w-0 items-center gap-1.5">
          {submitter && <ActorName actor={submitter} />}
          <span>
            {handoff ? 'gửi duyệt' : 'cập nhật'} <time dateTime={submittedAt}>{timeAgo(submittedAt)}</time>
          </span>
        </span>
      </div>
      <h2 className="text-base leading-snug font-semibold">
        <button
          id={titleId}
          type="button"
          aria-haspopup="dialog"
          className="text-left wrap-anywhere underline-offset-4 hover:underline"
          onClick={(event) => onOpen(task, event.currentTarget)}
        >
          {task.title}
        </button>
      </h2>
      <div className="grid gap-2.5 rounded-lg bg-muted/60 px-3 py-2.5 text-sm">
        <InboxText title="Kết quả" text={task.result} empty="Chưa có kết quả." onMore={(t) => onOpen(task, t)} />
        {task.verify.trim() && (
          <InboxText collapsible title="Cách kiểm tra" text={task.verify} onMore={(t) => onOpen(task, t)} />
        )}
      </div>
      {handoff?.note && (
        <blockquote className="border-l-2 pl-3">
          <RichText text={handoff.note} className="max-h-40 overflow-hidden text-muted-foreground" />
        </blockquote>
      )}
      {error && <ActionError title={'Chưa xử lý được ' + task.id} message={error} className="" />}
      {/* AutoHeight clips its overflow to animate the height; 4px of inner room keeps borders and 3px focus rings whole. */}
      <AutoHeight
        deps={[returning, fieldError]}
        transition={heightMoves ? undefined : { duration: 0 }}
        className="-m-1 p-1"
      >
        {returning ? (
          <form noValidate onSubmit={sendBack} className="grid gap-3" aria-busy={busy === 'return'}>
            <Textarea
              label="Lý do trả lại"
              name="reason"
              value={reason}
              onChange={(value) => {
                setReason(value)
                if (fieldError) setFieldError('')
              }}
              error={fieldError}
              limit={taskLimits.comment}
              trimCount
              images
              rows={3}
              autoFocus
              disabled={!!busy}
              placeholder="Nội dung cần sửa"
            />
            <div className="action-row">
              <Button
                type="button"
                variant="ghost"
                disabled={!!busy}
                onClick={() => {
                  setReturning(false)
                  setFieldError('')
                }}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={!!busy}>
                {busy === 'return' ? 'Đang trả lại…' : 'Gửi và trả lại'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="action-row">
            <Button
              variant="outline"
              disabled={!!busy}
              onClick={() => {
                setHeightMoves(true)
                setReturning(true)
              }}
            >
              Trả lại
            </Button>
            <Button
              disabled={!!busy}
              onClick={() => void run('approve', () => approveTask(task), 'Đã duyệt ' + task.id + '.')}
            >
              <CheckIcon />
              {busy === 'approve' ? 'Đang duyệt…' : 'Duyệt'}
            </Button>
          </div>
        )}
      </AutoHeight>
    </article>
  )
}

/** A task whose Agent asked the owner something, with room to answer right there. */
function QuestionItem({
  task,
  project,
  question,
  onOpen,
  onSettled,
}: ItemActions & { task: Task; project?: Project; question: Question }) {
  const titleId = useId()
  const ref = useRef<HTMLElement>(null)
  const [answer, setAnswer] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function send(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const message = reasonError(answer, taskLimits.comment, 'Nhập câu trả lời.')
    setFieldError(message)
    if (message) return
    const hadFocus = Boolean(ref.current?.contains(document.activeElement))
    setBusy(true)
    setError('')
    try {
      await answerQuestion(task, answer.trim())
      leave(ref.current?.closest('li'), hadFocus)
      await onSettled('Đã trả lời ' + task.id + '.')
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  return (
    <article
      ref={ref}
      aria-labelledby={titleId}
      aria-busy={busy}
      data-question
      className="grid gap-3 rounded-xl border bg-card p-4"
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
        <span className="font-mono">{task.id}</span>
        <QuestionTag />
        {project && (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <ProjectMark color={project.color} className="size-4 [&_svg]:size-3!" />
            <span className="truncate">{project.name}</span>
          </span>
        )}
        {task.priority !== 'normal' && <PriorityTag priority={task.priority} />}
        <span className="ml-auto inline-flex min-w-0 items-center gap-1.5">
          <ActorName actor={question.actor} />
          <span>
            hỏi <time dateTime={question.createdAt}>{timeAgo(question.createdAt)}</time>
          </span>
        </span>
      </div>
      <h2 className="text-base leading-snug font-semibold">
        <button
          id={titleId}
          type="button"
          aria-haspopup="dialog"
          className="text-left wrap-anywhere underline-offset-4 hover:underline"
          onClick={(event) => onOpen(task, event.currentTarget)}
        >
          {task.title}
        </button>
      </h2>
      <div className="rounded-lg bg-muted/60 px-3 py-2.5 text-sm">
        <InboxText title="Câu hỏi" text={question.body} onMore={(t) => onOpen(task, t)} />
      </div>
      {error && <ActionError title={'Chưa gửi được câu trả lời cho ' + task.id} message={error} className="" />}
      <form noValidate onSubmit={send} className="grid gap-3">
        <Textarea
          label="Trả lời"
          name="answer"
          value={answer}
          onChange={(value) => {
            setAnswer(value)
            if (fieldError) setFieldError('')
          }}
          error={fieldError}
          limit={taskLimits.comment}
          trimCount
          images
          rows={2}
          disabled={busy}
          placeholder="Viết câu trả lời cho Agent"
        />
        <div className="action-row">
          <Button type="submit" disabled={busy}>
            {busy ? 'Đang gửi…' : 'Gửi trả lời'}
          </Button>
        </div>
      </form>
    </article>
  )
}

/**
 * Agents' questions first, longest waiting first, since work stands still until they are answered.
 * Then tasks waiting for the owner, high priority first and then the longest waiting, each with the Agent's result,
 * its hand-off note, and Approve / Return right there. Handled items leave the list and the others close up.
 */
export function ReviewInbox({
  tasks,
  projects,
  handoffs,
  questions,
  showProject,
  ...actions
}: ItemActions & {
  tasks: Task[]
  projects: Project[]
  handoffs: Handoff[]
  questions: Question[]
  showProject: boolean
}) {
  const move = useTempoTransition(spring.reflow)
  const fade = useTempoTransition(transition.fade)
  const byTask = new Map(handoffs.map((handoff) => [handoff.taskId, handoff]))
  const find = (task: Task) => (showProject ? projects.find((p) => p.id === task.projectId) : undefined)
  const asked = questions.flatMap((question) => {
    const task = tasks.find((item) => item.id === question.taskId)
    return task ? [{ task, question }] : []
  })
  const items = tasks
    .filter((task) => task.status === 'review')
    .map((task) => ({ task, handoff: byTask.get(task.id) }))
    .toSorted(
      (a, b) =>
        priorities.indexOf(b.task.priority) - priorities.indexOf(a.task.priority) ||
        (a.handoff?.createdAt ?? a.task.updatedAt).localeCompare(b.handoff?.createdAt ?? b.task.updatedAt) ||
        taskIds.compare(a.task.id, b.task.id),
    )
  return (
    <ReducedMotionConfig>
      <ul
        aria-label={asked.length ? 'Câu hỏi và công việc chờ duyệt' : 'Công việc chờ duyệt'}
        className="flex flex-col gap-3"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {asked.map(({ task, question }) => (
            <motion.li
              key={'question-' + task.id}
              layout="position"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0, transition: { ...move, opacity: fade } }}
              exit={{ opacity: 0, scale: 0.96, transition: fade }}
              transition={move}
            >
              <QuestionItem task={task} question={question} project={find(task)} {...actions} />
            </motion.li>
          ))}
          {items.map(({ task, handoff }) => (
            <motion.li
              key={task.id}
              layout="position"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0, transition: { ...move, opacity: fade } }}
              exit={{ opacity: 0, scale: 0.96, transition: fade }}
              transition={move}
            >
              <ReviewItem task={task} handoff={handoff} project={find(task)} {...actions} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </ReducedMotionConfig>
  )
}
