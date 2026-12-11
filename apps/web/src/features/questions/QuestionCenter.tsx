import { useState } from 'react'
import type { Question, Task } from '@vibeboard/contracts'
import { ActorName } from '@/components/app/ActorName'
import { MotionIcon } from '@/components/app/MotionIcon'
import { RichText } from '@/components/app/RichText'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { timeAgo } from '@/lib/time'
import { QuestionReply } from './QuestionReply'

/** Moving icon in the top bar while Agents wait for answers; it opens the questions with room to answer each. */
export function QuestionCenter({
  questions,
  tasks,
  onOpenTask,
  onAnswered,
}: {
  questions: Question[]
  tasks: Task[]
  onOpenTask: (id: string, trigger: HTMLElement | null) => void
  onAnswered: (message: string) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  if (!questions.length) return null
  const label = questions.length + ' câu hỏi cần bạn trả lời'
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative shrink-0 bg-amber-100 text-amber-900 hover:bg-amber-200 hover:text-amber-900 aria-expanded:bg-amber-200 aria-expanded:text-amber-900 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900 dark:hover:text-amber-100 dark:aria-expanded:bg-amber-900 dark:aria-expanded:text-amber-100 pointer-coarse:size-11"
          />
        }
        aria-label={label}
        title={label}
      >
        <MotionIcon name="question" mode="loop" className="size-5" />
        <span
          aria-hidden
          className="absolute -top-0.5 right-0 min-w-3.5 rounded-full bg-amber-800 px-0.5 text-center text-[9px] leading-3.5 font-semibold text-white tabular-nums dark:bg-amber-300 dark:text-amber-950"
        >
          {questions.length > 99 ? '99+' : questions.length}
        </span>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        inert={!open}
        aria-hidden={!open || undefined}
        sideOffset={8}
        className="max-h-[min(38rem,calc(100dvh-5rem))] w-[27rem] max-w-[calc(100vw-1.25rem)] gap-0 overflow-y-auto overscroll-contain rounded-xl p-0 shadow-lg"
      >
        <PopoverTitle className="px-4 pt-3.5 pb-2.5 text-base font-semibold tracking-tight">
          Agent đang chờ bạn trả lời
        </PopoverTitle>
        <ul className="shrink-0 divide-y border-t">
          {questions.map((question) => {
            const task = tasks.find((item) => item.id === question.taskId)
            return (
              <li key={question.id} className="grid min-w-0 gap-3 p-4">
                <div className="grid min-w-0 gap-1">
                  <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                    <span className="shrink-0 font-mono">{question.taskId}</span>
                    <span className="ml-auto inline-flex min-w-0 items-center gap-1.5">
                      <ActorName actor={question.actor} />
                      <time dateTime={question.createdAt} className="shrink-0">
                        {timeAgo(question.createdAt)}
                      </time>
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    className="justify-self-start text-left text-sm font-semibold wrap-anywhere underline-offset-4 hover:underline"
                    onClick={(event) => {
                      setOpen(false)
                      onOpenTask(question.taskId, event.currentTarget)
                    }}
                  >
                    {task?.title ?? question.taskId}
                  </button>
                </div>
                <RichText text={question.body} />
                <QuestionReply
                  question={question}
                  onAnswered={async (message) => {
                    // The last answer takes this list and its button away; the keyboard carries on in the page.
                    if (questions.length === 1) {
                      setOpen(false)
                      document.getElementById('workspace-content')?.focus()
                    }
                    await onAnswered(message)
                  }}
                />
              </li>
            )
          })}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
