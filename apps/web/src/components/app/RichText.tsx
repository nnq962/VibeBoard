import { isValidElement, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import Markdown, { type Components } from 'react-markdown'
import { CopyButton, CopyButtonIcon } from '@animate-ui/react/primitives/buttons/copy'
import remarkGfm from 'remark-gfm'
import { ImageThumb } from '@/components/app/ImageThumb'
import { Button } from '@/components/ui/button'
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from '@/components/ui/code-block'
import { useHighlightedCode } from '@/hooks/use-highlighted-code'
import { CheckIcon, CopyIcon } from '@/icons'
import { cn } from '@/lib/utils'

/** Names shown above a code block for the languages people write most. */
const languageNames: Record<string, string> = {
  bash: 'Bash',
  sh: 'Shell',
  shell: 'Shell',
  zsh: 'Shell',
  js: 'JavaScript',
  javascript: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  tsx: 'TSX',
  jsx: 'JSX',
  json: 'JSON',
  yaml: 'YAML',
  yml: 'YAML',
  py: 'Python',
  python: 'Python',
  sql: 'SQL',
  css: 'CSS',
  html: 'HTML',
  diff: 'Diff',
  md: 'Markdown',
  markdown: 'Markdown',
}

/** The text and language of the `<code>` react-markdown puts inside a fenced block's `<pre>`. */
function fencedCode(children: ReactNode) {
  const code = Array.isArray(children) ? children[0] : children
  if (!isValidElement<{ className?: string; children?: ReactNode }>(code)) return { text: '', language: '' }
  const language = /language-([\w+-]+)/.exec(code.props.className ?? '')?.[1] ?? ''
  const text = String(code.props.children ?? '').replace(/\n$/, '')
  return { text, language }
}

/** A fenced code block: its language, a copy button, and syntax colors for the languages the highlighter knows. */
function RichCode({ children }: { children?: ReactNode }) {
  const { text, language } = fencedCode(children)
  const lines = useHighlightedCode(text, language || 'text')
  return (
    <CodeBlock size="sm" className="rich-code">
      <CodeBlockHeader>
        <CodeBlockTitle className="font-mono text-muted-foreground">
          {languageNames[language.toLowerCase()] ?? (language || 'Code')}
        </CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value={text} aria-label="Sao chép đoạn code" title="Sao chép đoạn code" />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent>
        {lines.map((line, index) => (
          <CodeBlockLine key={index}>{line}</CodeBlockLine>
        ))}
      </CodeBlockContent>
    </CodeBlock>
  )
}

const components: Components = {
  pre: ({ children }) => <RichCode>{children}</RichCode>,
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
  img: ({ src, alt }) =>
    typeof src === 'string' ? <ImageThumb src={src} alt={alt ?? ''} className="rich-image" /> : null,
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

/** A document is long enough for its headings to show their levels. */
const documentComponents: Components = {
  ...components,
  h1: ({ children }) => <h2>{children}</h2>,
  h2: ({ children }) => <h3>{children}</h3>,
}

/**
 * Text an Agent or the owner wrote, shown as Markdown: headings, lists, tables, code and links. Single line breaks
 * stay line breaks, since most notes are written that way. Raw HTML in the text is shown as text, not run.
 */
export function RichText({
  text,
  className,
  document = false,
  ref,
}: {
  text: string
  /** A document of its own rather than a note. */
  document?: boolean
  className?: string
  ref?: RefObject<HTMLDivElement | null>
}) {
  return (
    <div ref={ref} className={cn('rich-text', className)}>
      <Markdown remarkPlugins={[remarkGfm]} components={document ? documentComponents : components}>
        {text}
      </Markdown>
    </div>
  )
}

/**
 * The rendered Markdown as plain HTML for pasting elsewhere: code blocks back to a bare `<pre><code>`, and no buttons,
 * classes, styles or data attributes, which mean nothing outside this app.
 */
function plainHtml(root: HTMLElement) {
  const copy = root.cloneNode(true) as HTMLElement
  for (const thumb of copy.querySelectorAll('[data-image-thumb]')) thumb.replaceWith(...thumb.childNodes)
  for (const block of copy.querySelectorAll('[data-slot="code-block"]')) {
    const pre = document.createElement('pre')
    const code = document.createElement('code')
    code.textContent = [...block.querySelectorAll('[data-slot="code-block-line-content"]')]
      .map((line) => line.textContent)
      .join('\n')
    pre.append(code)
    block.replaceWith(pre)
  }
  for (const element of copy.querySelectorAll('*')) {
    for (const name of element.getAttributeNames())
      if (
        name === 'class' ||
        name === 'style' ||
        name === 'tabindex' ||
        name.startsWith('data-') ||
        name.startsWith('aria-')
      )
        element.removeAttribute(name)
    if (element.matches('button')) element.remove()
  }
  return copy.innerHTML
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
  variant = 'ghost',
  size = 'xs',
}: {
  source: string
  rendered: RefObject<HTMLElement | null>
  label: string
  className?: string
  variant?: 'ghost' | 'default'
  size?: 'xs' | 'default'
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copy() {
    const html = rendered.current ? plainHtml(rendered.current) : ''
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
    <CopyButton
      asChild
      copied={state === 'copied'}
      content={source}
      onClick={(event) => {
        // The app supplies both HTML and Markdown. Leave the clipboard write to the rich copy handler.
        event.preventDefault()
        void copy()
      }}
    >
      <Button
        type="button"
        variant={variant}
        size={size}
        className={cn(variant === 'ghost' && 'text-muted-foreground', className)}
        aria-label={label}
        title={state === 'failed' ? 'Trình duyệt chặn sao chép. Hãy chọn đoạn văn bản để sao chép thủ công.' : label}
      >
        <CopyButtonIcon icon={<CopyIcon />} copiedIcon={<CheckIcon />} />
        <span aria-live="polite">
          {state === 'copied' ? 'Đã sao chép' : state === 'failed' ? 'Không sao chép được' : 'Sao chép'}
        </span>
      </Button>
    </CopyButton>
  )
}
