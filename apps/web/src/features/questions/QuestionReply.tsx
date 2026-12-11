import { useState, type FormEvent } from 'react'
import { taskLimits, type Question } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { Textarea } from '@/components/app/form-fields'
import { Button } from '@/components/ui/button'
import { answerQuestion, reasonError } from '@/features/tasks/review-actions'
import { messageOf } from '@/lib/api'
import { cn } from '@/lib/utils'

interface Draft {
  writing: boolean
  picked: string
  text: string
}

// Half-written answers by question, so closing the header's list or leaving the page does not lose them.
const drafts = new Map<number, Draft>()

/**
 * The ways to answer a question: one click on an answer the Agent offered, or "Nhập thêm" to write one, with an offered
 * answer picked to go along or not. A question without offered answers starts with the text box.
 */
export function QuestionReply({
  question,
  onAnswered,
}: {
  question: Question
  onAnswered: (message: string) => Promise<void>
}) {
  const choices = question.options
  const [draft, setDraft] = useState<Draft>(
    () => drafts.get(question.id) ?? { writing: !choices.length, picked: '', text: '' },
  )
  const [focus, setFocus] = useState(false)
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function change(changes: Partial<Draft>) {
    const next = { ...draft, ...changes }
    drafts.set(question.id, next)
    setDraft(next)
    setFieldError('')
  }
  async function send(answer: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await answerQuestion(question, answer)
      drafts.delete(question.id)
      await onAnswered(
        question.waiting
          ? `Đã trả lời ${question.taskId}. ${question.actor} sẽ làm tiếp.`
          : `Đã trả lời ${question.taskId}. Nhắn ${question.actor} để làm tiếp.`,
      )
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    const answer = [draft.picked, draft.text.trim()].filter(Boolean).join('\n\n')
    const missing = choices.length ? 'Chọn một phương án hoặc nhập câu trả lời.' : 'Nhập câu trả lời.'
    const message = reasonError(answer, taskLimits.comment, missing)
    setFieldError(message)
    if (!message) void send(answer)
  }

  return (
    <form noValidate onSubmit={submit} aria-busy={busy} className="grid min-w-0 gap-3">
      <p className="flex items-center gap-2 text-xs text-muted-foreground" data-waiting={question.waiting || undefined}>
        <span
          aria-hidden
          className={cn(
            'size-1.5 shrink-0 rounded-full',
            question.waiting ? 'bg-emerald-500 motion-safe:animate-pulse' : 'bg-muted-foreground/50',
          )}
        />
        {question.waiting
          ? `${question.actor} đang chờ và sẽ làm tiếp ngay khi bạn trả lời.`
          : `${question.actor} không đứng chờ. Trả lời xong, hãy nhắn để làm tiếp.`}
      </p>
      {error && <ActionError title="Chưa gửi được câu trả lời" message={error} className="" />}
      {choices.length > 0 && (
        <div role="group" aria-label="Phương án trả lời" className="grid gap-1.5">
          {choices.map((choice, index) => {
            const picked = draft.writing && draft.picked === choice
            return (
              <Button
                key={index}
                type="button"
                variant="outline"
                disabled={busy}
                aria-pressed={draft.writing ? picked : undefined}
                className={cn(
                  'h-auto min-h-9 justify-start gap-2.5 px-2.5 py-1.5 text-left leading-snug font-normal whitespace-normal',
                  picked && 'border-ring bg-muted font-medium',
                )}
                onClick={() => {
                  if (draft.writing) change({ picked: picked ? '' : choice })
                  else void send(choice)
                }}
              >
                <span
                  aria-hidden
                  className={cn(
                    'inline-grid size-5 shrink-0 place-items-center rounded-full bg-muted text-xs font-medium tabular-nums',
                    picked && 'bg-primary text-primary-foreground',
                  )}
                >
                  {index + 1}
                </span>
                <span className="min-w-0 wrap-anywhere">{choice}</span>
              </Button>
            )
          })}
        </div>
      )}
      {draft.writing ? (
        <>
          <Textarea
            label={choices.length ? 'Bổ sung' : 'Trả lời'}
            name="answer"
            value={draft.text}
            onChange={(text) => change({ text })}
            error={fieldError}
            limit={taskLimits.comment}
            trimCount
            images
            rows={2}
            autoFocus={focus}
            disabled={busy}
            placeholder={
              choices.length ? 'Chọn một phương án ở trên rồi ghi thêm, hoặc tự viết' : 'Viết câu trả lời cho Agent'
            }
          />
          <div className="action-row">
            {choices.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => change({ writing: false, picked: '' })}
              >
                Hủy
              </Button>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? 'Đang gửi…' : 'Gửi trả lời'}
            </Button>
          </div>
        </>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="justify-self-start text-muted-foreground"
          disabled={busy}
          onClick={() => {
            setFocus(true)
            change({ writing: true })
          }}
        >
          Nhập thêm hoặc trả lời khác
        </Button>
      )}
    </form>
  )
}
