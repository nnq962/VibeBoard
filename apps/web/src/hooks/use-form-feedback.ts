import { useLayoutEffect, useRef, useState, type FocusEvent } from 'react'

export function fieldMessages(issues: ReadonlyArray<{ path: readonly PropertyKey[]; message: string }>) {
  const messages: Record<string, string> = {}
  for (const issue of issues) {
    const name = issue.path[0]
    if (typeof name === 'string' && !Object.hasOwn(messages, name)) messages[name] = issue.message
  }
  return messages
}

export function useFormFeedback<T extends Record<string, string>>(values: T, messages: Record<string, string>) {
  const formRef = useRef<HTMLFormElement>(null)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [attempt, setAttempt] = useState(0)
  const [remote, setRemote] = useState<Record<string, { value: string; message: string }>>({})

  useLayoutEffect(() => {
    if (attempt) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [attempt])

  function field(name: Extract<keyof T, string>) {
    const remoteIssue = remote[name]
    return {
      name,
      error:
        ((attempt > 0 || touched[name]) && messages[name]) ||
        (remoteIssue?.value === values[name] ? remoteIssue?.message : undefined),
      onBlur: (event: FocusEvent<HTMLElement>) => {
        // Footer actions validate on submit. Showing a blur error first can move the button during the click.
        const next = event.relatedTarget
        if (!formRef.current?.contains(next) || next?.matches('[type="submit"]')) return
        setTouched((previous) => (previous[name] ? previous : { ...previous, [name]: true }))
      },
    }
  }

  function validate() {
    if (!Object.keys(messages).length) return true
    setAttempt((count) => count + 1)
    return false
  }

  function report(issues: ReadonlyArray<{ field: string; message: string }>) {
    const fields: typeof remote = {}
    for (const { field, message } of issues) {
      if (Object.hasOwn(values, field) && !Object.hasOwn(fields, field))
        fields[field] = { value: values[field], message }
    }
    if (!Object.keys(fields).length) return false
    setRemote(fields)
    setAttempt((count) => count + 1)
    return true
  }

  function reset() {
    setTouched({})
    setAttempt(0)
    setRemote({})
  }

  return { formRef, field, validate, report, reset }
}
