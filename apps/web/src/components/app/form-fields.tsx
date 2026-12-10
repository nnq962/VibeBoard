import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react'
import { attachmentIds, imageMarkdown, imageTypes } from '@vibeboard/contracts'
import { Button } from '@/components/ui/button'
import { Input as BaseInput } from '@/components/ui/input'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { ErrorIcon, UploadIcon } from '@/icons'
import { messageOf, uploadImage } from '@/lib/api'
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
import { toast } from '@/components/ui/toast'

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
  action,
  children,
}: FieldProps & {
  /** A control at the end of the label's line. */
  action?: ReactNode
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
        {action}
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
  images,
  ...props
}: TextFieldProps & {
  trimCount?: boolean
  /** Takes images pasted, dropped or chosen, uploads them and puts their Markdown in the text. */
  images?: boolean
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, keyof TextFieldProps>) {
  const control = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [uploads, setUploads] = useState(0)
  const [dropping, setDropping] = useState(false)
  // The text may change while an image uploads, so it goes into the latest one.
  const latest = useRef(value)
  useLayoutEffect(() => {
    latest.current = value
  }, [value])
  const shown = images ? attachmentIds(value) : []

  function insert(markdown: string) {
    const text = latest.current
    const at = control.current?.selectionEnd ?? text.length
    const before = text.slice(0, at)
    const after = text.slice(at)
    const start = before + (before && !before.endsWith('\n') ? '\n' : '') + markdown + '\n'
    latest.current = start + after.replace(/^\n/, '')
    onChange(latest.current)
    // Once React has put the new text in, the caret goes after the image.
    requestAnimationFrame(() => control.current?.setSelectionRange(start.length, start.length))
  }
  async function attach(files: File[]) {
    setUploads((count) => count + 1)
    for (const file of files) {
      try {
        insert(imageMarkdown(await uploadImage(file)))
      } catch (error) {
        toast.add({ type: 'error', title: 'Chưa đính được ' + file.name, description: messageOf(error) })
      }
    }
    setUploads((count) => count - 1)
  }
  const pictures = (files: FileList) => Array.from(files).filter((file) => file.type.startsWith('image/'))

  return (
    <LabeledField
      label={label}
      hint={hint}
      error={error}
      required={required}
      action={
        images && (
          <>
            <input
              ref={picker}
              type="file"
              accept={imageTypes.join()}
              multiple
              hidden
              onChange={(event) => {
                const files = pictures(event.target.files!)
                event.target.value = ''
                if (files.length) void attach(files)
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="ml-auto text-muted-foreground"
              disabled={props.disabled || uploads > 0}
              title="Chọn ảnh, hoặc dán hay kéo ảnh vào ô này"
              aria-label={'Thêm ảnh vào ' + label}
              onClick={() => picker.current?.click()}
            >
              <UploadIcon />
              <span aria-live="polite">{uploads ? 'Đang tải ảnh…' : 'Thêm ảnh'}</span>
            </Button>
          </>
        )
      }
      length={trimCount ? value.trim().length : value.length}
      limit={limit}
    >
      {(attributes) => (
        <>
          <BaseTextarea
            {...props}
            {...attributes}
            ref={control}
            data-dropping={dropping || undefined}
            {...(images &&
              ({
                onPaste: (event) => {
                  // Text copied from a document may bring a picture of itself along; the text is what is meant.
                  const files = pictures(event.clipboardData.files)
                  if (!files.length || event.clipboardData.types.includes('text/plain')) return
                  event.preventDefault()
                  void attach(files)
                },
                onDragOver: (event) => {
                  if (!event.dataTransfer.types.includes('Files')) return
                  event.preventDefault()
                  setDropping(true)
                },
                onDragLeave: () => setDropping(false),
                onDrop: (event) => {
                  setDropping(false)
                  if (!event.dataTransfer.files.length) return
                  // Any other file would open in place of the board.
                  event.preventDefault()
                  const files = pictures(event.dataTransfer.files)
                  if (files.length) void attach(files)
                },
              } satisfies TextareaHTMLAttributes<HTMLTextAreaElement>))}
            className="max-h-64 resize-y text-foreground data-dropping:border-ring data-dropping:ring-3 data-dropping:ring-ring/50"
            value={value}
            required={required}
            onChange={(event) => onChange(event.target.value)}
          />
          {shown.length > 0 && (
            <div className="flex flex-wrap gap-1.5" aria-label={'Ảnh trong ' + label} role="group">
              {shown.map((id) => (
                <img
                  key={id}
                  src={'/api/attachments/' + id}
                  alt=""
                  className="size-14 rounded-md border object-cover"
                />
              ))}
            </div>
          )}
        </>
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
}: FieldProps & {
  name?: string
  value: K
  choices: Record<K, string>
  onChange: (value: K) => void
  icon?: (value: K) => ReactNode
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
          <SelectTrigger {...attributes} aria-required={required} className="w-full text-foreground">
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
