import { useId, type ComponentProps, type ComponentType, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { Button as BaseButton } from '@/components/ui/button'
import { Input as BaseInput } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea as BaseTextarea } from '@/components/ui/textarea'

export type Glyph = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
type ButtonProps = Omit<ComponentProps<typeof BaseButton>, 'variant' | 'size'> & {
  leadingIcon?: Glyph
  iconOnly?: boolean
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'small' | 'regular'
}

const variants = { primary: 'default', secondary: 'outline', ghost: 'ghost', danger: 'destructive' } as const

export function Button({ leadingIcon: Icon, iconOnly, variant = 'primary', size = 'regular', children, ...props }: ButtonProps) {
  const baseSize = iconOnly ? (size === 'small' ? 'icon-sm' : 'icon') : (size === 'small' ? 'sm' : 'default')
  return (
    <BaseButton type="button" variant={variants[variant]} size={baseSize} {...props}>
      {Icon && <Icon aria-hidden />}{children}
    </BaseButton>
  )
}

interface TextFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
}

export function Input({ label, value, onChange, hint, autoFocus, ...props }: TextFieldProps & {
  hint?: string
} & Omit<InputHTMLAttributes<HTMLInputElement>, keyof TextFieldProps>) {
  const id = useId()
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}{props.required && <span aria-hidden className="text-muted-foreground">*</span>}</Label>
      <BaseInput id={id} value={value} onChange={event => onChange(event.target.value)} data-initial-focus={autoFocus || undefined}
        aria-describedby={hint ? id + '-hint' : undefined} {...props} />
      {hint && <p id={id + '-hint'} className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function Textarea({ label, value, onChange, ...props }: TextFieldProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, keyof TextFieldProps>) {
  const id = useId()
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <BaseTextarea id={id} className="resize-y" value={value} onChange={event => onChange(event.target.value)} {...props} />
    </div>
  )
}

export function Choice<K extends string>({ label, value, choices, onChange, icon }: {
  label: string; value: K; choices: Record<K, string>; onChange: (value: K) => void; icon?: (value: K) => ReactNode
}) {
  const id = useId()
  const items = (Object.keys(choices) as K[]).map(key => ({ value: key, label: choices[key] }))
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select items={items} value={value} onValueChange={next => { if (next !== null) onChange(next) }}>
        <SelectTrigger id={id} className="w-full"><SelectValue className="min-w-0 items-center gap-2 truncate">{icon && <>{icon(value)}{choices[value]}</>}</SelectValue></SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            <SelectLabel>{label}</SelectLabel>
            {items.map(item => (
              <SelectItem key={item.value} value={item.value}>{icon?.(item.value)}{item.label}</SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}
