import {
  useId,
  type FocusEventHandler,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react'
import { Input as BaseInput } from '@/components/ui/input'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { ErrorIcon } from '@/icons'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea as BaseTextarea } from '@/components/ui/textarea'

interface FieldProps {
  label: string
  error?: string
  hint?: string
  required?: boolean
}

interface ControlAttributes {
  id: string
  'aria-invalid'?: true
  'aria-describedby'?: string
}

const quantity = new Intl.NumberFormat('vi')

function LabeledField({
  label,
  error,
  hint,
  required,
  length,
  limit,
  children,
}: FieldProps & {
  length?: number
  limit?: number
  children: (props: ControlAttributes) => ReactNode
}) {
  const id = useId()
  const showCount = limit !== undefined && length !== undefined && length >= Math.ceil(limit * 0.85)
  return (
    <Field data-invalid={!!error} className="min-w-0 gap-1.5 [&>[aria-invalid=true]:not(:focus-visible)]:ring-0">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <FieldLabel htmlFor={id} className="gap-1">
          {label}
          {required && (
            <span aria-hidden className="text-destructive">
              *
            </span>
          )}
        </FieldLabel>
        {showCount && (
          <span
            className={
              'shrink-0 text-xs tabular-nums ' + (length > limit ? 'text-destructive' : 'text-muted-foreground')
            }
            aria-hidden
          >
            {quantity.format(length)} / {quantity.format(limit)}
          </span>
        )}
      </div>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error || hint ? id + '-message' : undefined,
      })}
      {error ? (
        <FieldError id={id + '-message'} className="flex items-start gap-1.5 text-xs leading-5">
          <ErrorIcon className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 wrap-anywhere">{error}</span>
        </FieldError>
      ) : (
        hint && (
          <FieldDescription id={id + '-message'} className="text-xs leading-relaxed">
            {hint}
          </FieldDescription>
        )
      )}
    </Field>
  )
}

interface TextFieldProps extends FieldProps {
  value: string
  onChange: (value: string) => void
  limit?: number
}

export function Input({
  label,
  value,
  onChange,
  hint,
  error,
  required,
  limit,
  autoFocus,
  ...props
}: TextFieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, keyof TextFieldProps>) {
  return (
    <LabeledField
      label={label}
      hint={hint}
      error={error}
      required={required}
      length={value.trim().length}
      limit={limit}
    >
      {(attributes) => (
        <BaseInput
          {...props}
          {...attributes}
          value={value}
          required={required}
          onChange={(event) => onChange(event.target.value)}
          className="text-foreground read-only:bg-muted/50 read-only:text-muted-foreground"
          data-initial-focus={autoFocus || undefined}
        />
      )}
    </LabeledField>
  )
}

export function Textarea({
  label,
  value,
  onChange,
  hint,
  error,
  required,
  limit,
  trimCount,
  ...props
}: TextFieldProps & {
  trimCount?: boolean
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, keyof TextFieldProps>) {
  return (
    <LabeledField
      label={label}
      hint={hint}
      error={error}
      required={required}
      length={trimCount ? value.trim().length : value.length}
      limit={limit}
    >
      {(attributes) => (
        <BaseTextarea
          {...props}
          {...attributes}
          className="max-h-64 resize-y text-foreground"
          value={value}
          required={required}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </LabeledField>
  )
}

export function Choice<K extends string>({
  label,
  value,
  choices,
  onChange,
  icon,
  name,
  error,
  required,
  onBlur,
}: FieldProps & {
  name?: string
  value: K
  choices: Record<K, string>
  onChange: (value: K) => void
  icon?: (value: K) => ReactNode
  onBlur?: FocusEventHandler<HTMLButtonElement>
}) {
  const items = (Object.keys(choices) as K[]).map((key) => ({ value: key, label: choices[key] }))
  return (
    <LabeledField label={label} error={error} required={required}>
      {(attributes) => (
        <Select
          items={items}
          name={name}
          value={value}
          required={required}
          onValueChange={(next) => {
            if (next !== null) onChange(next)
          }}
        >
          <SelectTrigger {...attributes} onBlur={onBlur} aria-required={required} className="w-full text-foreground">
            <SelectValue className="min-w-0 items-center gap-2 truncate">
              {icon && (
                <>
                  {icon(value)}
                  {choices[value]}
                </>
              )}
            </SelectValue>
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              <SelectLabel>{label}</SelectLabel>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {icon?.(item.value)}
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      )}
    </LabeledField>
  )
}
