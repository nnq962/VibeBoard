import { useEffect, useRef, useState, type RefObject } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Button } from '@/components/ui/button'
import { CheckIcon, CopyIcon } from '@/icons'
import { cn } from '@/lib/utils'

const components: Components = {
  // Agents' notes rarely need page-sized headings; every level reads as a section title.
  h1: ({ children }) => <h4>{children}</h4>,
  h2: ({ children }) => <h4>{children}</h4>,
  h3: ({ children }) => <h4>{children}</h4>,
  table: ({ children }) => (
    // Focusable and named so a keyboard can scroll a table wider than the panel.
    <div className="rich-table" role="region" aria-label="Bảng" tabIndex={0}>
      <table>{children}</table>
    </div>
  ),
  a: ({ href = '', children }) => {
    // In-page links would change the hash, which this app uses to navigate between pages.
    const external = /^(https?:|mailto:)/.test(href)
    return (
      <a href={href} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
        {children}
      </a>
    )
  },
}

/**
 * Text an Agent or the owner wrote, shown as Markdown: headings, lists, tables, code and links. Single line breaks
 * stay line breaks, since most notes are written that way. Raw HTML in the text is shown as text, not run.
 */
export function RichText({
  text,
  className,
  ref,
}: {
  text: string
  className?: string
  ref?: RefObject<HTMLDivElement | null>
}) {
  return (
    <div ref={ref} className={cn('rich-text', className)}>
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </Markdown>
    </div>
  )
}

/**
 * Copies `source` with its formatting: HTML for apps that paste rich text (Docs, Notion, Mail), the Markdown itself
 * for plain-text places (editors, terminals). Falls back to the Markdown alone where rich copy is not allowed.
 */
export function CopyRichText({
  source,
  rendered,
  label,
  className,
}: {
  source: string
  rendered: RefObject<HTMLElement | null>
  label: string
  className?: string
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copy() {
    const html = rendered.current?.innerHTML ?? ''
    try {
      if (html && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([source], { type: 'text/plain' }),
          }),
        ])
      } else await navigator.clipboard.writeText(source)
      setState('copied')
    } catch {
      setState('failed')
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), 2500)
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      className={cn('text-muted-foreground', className)}
      aria-label={label}
      title={state === 'failed' ? 'Trình duyệt chặn sao chép. Hãy chọn đoạn văn bản để sao chép thủ công.' : label}
      onClick={() => void copy()}
    >
      {state === 'copied' ? <CheckIcon /> : <CopyIcon />}
      <span aria-live="polite">
        {state === 'copied' ? 'Đã sao chép' : state === 'failed' ? 'Không sao chép được' : 'Sao chép'}
      </span>
    </Button>
  )
}
