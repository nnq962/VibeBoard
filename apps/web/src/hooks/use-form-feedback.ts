import { useLayoutEffect, useRef, useState } from 'react'

export function fieldMessages(issues: ReadonlyArray<{ path: readonly PropertyKey[]; message: string }>) {
  const messages: Record<string, string> = {}
  for (const issue of issues) {
    const name = issue.path[0]
    if (typeof name === 'string' && !Object.hasOwn(messages, name)) messages[name] = issue.message
  }
  return messages
}

/**
 * Field errors for a form. Nothing shows while the user is still filling it in, leaving a field included: errors
 * appear on the first save, the first invalid field takes focus, and from then on each error goes away as soon as
 * its field is fixed. `report` shows errors the server sent back, until the value they were about changes.
 */
export function useFormFeedback<T extends Record<string, string>>(values: T, messages: Record<string, string>) {
  const formRef = useRef<HTMLFormElement>(null)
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
        (attempt > 0 && messages[name]) || (remoteIssue?.value === values[name] ? remoteIssue?.message : undefined),
    }
  }

  /** Call on save: true when the form is valid, otherwise shows every error. */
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
    setAttempt(0)
    setRemote({})
  }

  return { formRef, field, validate, report, reset }
}
