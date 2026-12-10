import { Children, isValidElement, useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { CopyButton, CopyButtonIcon } from '@animate-ui/react/primitives/buttons/copy'
import { Highlight, HighlightItem } from '@animate-ui/react/primitives/effects/highlight'
import { Fade } from '@animate-ui/react/primitives/effects/fade'
import { MotionIcon } from '@/components/app/MotionIcon'
import { Button, buttonVariants } from '@/components/ui/button'
import { CheckIcon, CopyIcon, DocsIcon, ErrorIcon } from '@/icons'
import { api, messageOf } from '@/lib/api'
import { slugify } from '@/lib/text'
import { cn } from '@/lib/utils'

interface Heading {
  id: string
  text: string
  level: 2 | 3
}

/** Plain text of rendered children, for heading ids and the copy button. */
function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children)
  return ''
}

/** The guide's section headings, read from the Markdown so the outline exists before anything renders. */
function headingsOf(markdown: string): Heading[] {
  return markdown
    .split('\n')
    .map((line) => /^(#{2,3})\s+(.*)$/.exec(line))
    .filter((match): match is RegExpExecArray => Boolean(match))
    .map((match) => {
      const text = match[2]!.replace(/`/g, '')
      return { id: slugify(text), text, level: match[1]!.length as 2 | 3 }
    })
}

function CodeBlock({ children }: { children: ReactNode }) {
  const code = Children.only(children) as ReactElement<{ className?: string; children?: ReactNode }>
  const language = /language-(\w+)/.exec(code.props.className ?? '')?.[1]
  const source = textOf(code.props.children).replace(/\n$/, '')
  const label = { sh: 'Terminal', bash: 'Terminal', toml: 'TOML', json: 'JSON' }[language ?? ''] ?? language ?? 'Mã'
  return (
    <figure className="docs-code">
      <figcaption>
        <span>{label}</span>
        <CopyButton asChild content={source}>
          <Button variant="ghost" size="icon-xs" className="group/copy text-muted-foreground" aria-label="Sao chép">
            <CopyButtonIcon icon={<CopyIcon />} copiedIcon={<CheckIcon />} />
          </Button>
        </CopyButton>
      </figcaption>
      {/* Focusable so a keyboard can scroll a long line into view. */}
      <pre tabIndex={0}>
        <code>{source}</code>
      </pre>
    </figure>
  )
}

const components: Components = {
  h1: () => null, // The page header shows the title.
  // tabIndex -1 lets the outline move focus to the section it scrolls to.
  h2: ({ children }) => (
    <h2 id={slugify(textOf(children).replace(/`/g, ''))} tabIndex={-1}>
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 id={slugify(textOf(children).replace(/`/g, ''))} tabIndex={-1}>
      {children}
    </h3>
  ),
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => (
    // Focusable and named so a keyboard can scroll a table wider than the page.
    <div className="docs-table" role="region" aria-label="Bảng" tabIndex={0}>
      <table>{children}</table>
    </div>
  ),
  a: ({ href = '', children }) => {
    // In-page links would change the hash, which this app uses to navigate between pages.
    const external = /^https?:/.test(href)
    return (
      <a href={href} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
        {children}
      </a>
    )
  },
}

/**
 * The section being read: the last heading that has scrolled past the top of the screen (the first one before any
 * has). Read on every scroll frame, so a fast scroll or a jump never leaves the outline on a section passed over.
 */
function useActiveHeading(headings: Heading[]) {
  const [active, setActive] = useState<string | null>(null)
  useEffect(() => {
    if (!headings.length) return
    let frame = 0
    const update = () => {
      frame = 0
      let current = headings[0]!.id
      for (const heading of headings) {
        const element = document.getElementById(heading.id)
        if (element && element.getBoundingClientRect().top <= 120) current = heading.id
      }
      setActive(current)
    }
    const onScroll = () => {
      frame ||= requestAnimationFrame(update)
    }
    // Capture catches whichever element scrolls: the page or the workspace.
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    window.addEventListener('resize', onScroll)
    onScroll()
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('scroll', onScroll, { capture: true })
      window.removeEventListener('resize', onScroll)
    }
  }, [headings])
  // Until the first scroll is read, the first section is the current one.
  return [active ?? headings[0]?.id ?? null, setActive] as const
}

/**
 * The Agent guide as a page: an outline that follows the reading position, code with copy buttons, and the
 * project's own paths filled in. Agents keep reading the same Markdown as text at /api/guide.
 */
export function DocsPage() {
  const [markdown, setMarkdown] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const headings = useMemo(() => (markdown ? headingsOf(markdown) : []), [markdown])
  const [active, setActive] = useActiveHeading(headings)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetch('/api/guide').then((response) => {
        if (!response.ok) throw new Error('Không tải được tài liệu (' + response.status + ').')
        return response.text()
      }),
      // Show this machine's paths instead of the placeholders written for any reader.
      api<{ apiUrl: string; mcpCommand: string[] }>('/agent-setup').catch(() => null),
    ]).then(
      ([text, setup]) => {
        if (cancelled) return
        const root = setup?.mcpCommand[1]?.replace(/\/packages\/mcp\/src\/index\.ts$/, '')
        setMarkdown(root ? text.replaceAll('/đường/dẫn/VibeBoard', root) : text)
      },
      (err) => {
        if (!cancelled) setError(messageOf(err))
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  function jump(id: string) {
    const target = document.getElementById(id)
    if (!target) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    target.focus({ preventScroll: true })
    setActive(id)
  }

  return (
    <div className="docs-page">
      {/* Same shape as the other pages' headers (ProjectHeader): emblem, title and line under it, action at the edge. */}
      <header className="docs-header">
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
          <span className="hidden size-12 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground sm:inline-grid [&_svg]:size-6!">
            <DocsIcon />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">Tài liệu API</h1>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Cách Agent đọc và cập nhật công việc qua MCP hoặc HTTP. Agent đọc cùng nội dung này dạng văn bản tại{' '}
              <code className="docs-inline-code">/api/guide</code>.
            </p>
          </div>
        </div>
        <a href="/api/guide" target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: 'outline' }))}>
          Bản văn bản cho Agent
        </a>
      </header>

      {error && (
        <div role="alert" className="mt-8 flex flex-wrap items-center gap-3 text-sm text-destructive">
          <ErrorIcon className="size-4" />
          {error}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setError('')
              setAttempt((n) => n + 1)
            }}
          >
            Thử lại
          </Button>
        </div>
      )}
      {!markdown && !error && (
        <p role="status" className="mt-8 flex items-center gap-2 text-sm text-muted-foreground">
          <MotionIcon name="loading" mode="loop" className="size-4" />
          Đang tải tài liệu…
        </p>
      )}

      {markdown && (
        <div className="docs-layout">
          <nav aria-label="Mục lục" className="docs-outline">
            <p className="mb-2 text-xs font-medium text-muted-foreground">Trên trang này</p>
            {/* The lit background glides from section to section as the reader scrolls (Animate UI Highlight). */}
            <Highlight
              controlledItems
              value={active}
              hover={false}
              click={false}
              className="inset-0 rounded-md bg-muted"
              transition={{ type: 'spring', stiffness: 350, damping: 35 }}
            >
              <ul className="grid gap-0.5">
                {headings.map((heading) => (
                  <li key={heading.id}>
                    <HighlightItem value={heading.id}>
                      <button
                        type="button"
                        aria-current={active === heading.id ? 'location' : undefined}
                        onClick={() => jump(heading.id)}
                        className={cn(
                          'relative z-10 w-full rounded-md px-2.5 py-1.5 text-left text-sm text-muted-foreground transition-colors hover:text-foreground',
                          heading.level === 3 && 'pl-5 text-[13px]',
                          active === heading.id && 'font-medium text-foreground',
                        )}
                      >
                        {heading.text}
                      </button>
                    </HighlightItem>
                  </li>
                ))}
              </ul>
            </Highlight>
          </nav>
          <Fade className="min-w-0">
            <article className="docs-prose">
              <Markdown remarkPlugins={[remarkGfm]} components={components}>
                {markdown}
              </Markdown>
            </article>
          </Fade>
        </div>
      )}
    </div>
  )
}
