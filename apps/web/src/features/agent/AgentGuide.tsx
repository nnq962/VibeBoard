import { useEffect, useRef, useState } from 'react'
import { CopyButton, CopyButtonIcon } from '@animate-ui/react/primitives/buttons/copy'
import type { Project } from '@vibeboard/contracts'
import { OverlayLayout } from '@/components/app/OverlayLayout'
import { Button, buttonVariants } from '@/components/ui/button'
import { CheckIcon, CopyIcon } from '@/icons'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'

interface AgentSetup {
  apiUrl: string
  mcpCommand: string[]
}

const quote = (value: string) => (/^[\w@%+=:,./-]+$/.test(value) ? value : "'" + value.replaceAll("'", "'\\''") + "'")

/**
 * Copies `content`; the button turns into "Đã sao chép" for a while. Only when the browser refuses to write the
 * clipboard does a hint to copy by hand appear, so a successful copy never changes the dialog's height.
 */
function CopyText({ content, label, variant }: { content: string; label: string; variant?: 'outline' }) {
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return (
    <>
      <CopyButton
        asChild
        content={content}
        copied={copied}
        onClick={(event) => {
          // This component copies itself, to learn whether it worked; the primitive only shows the state.
          event.preventDefault()
          navigator.clipboard.writeText(content).then(
            () => {
              setFailed(false)
              setCopied(true)
              window.clearTimeout(timer.current)
              timer.current = window.setTimeout(() => setCopied(false), 3000)
            },
            () => setFailed(true),
          )
        }}
      >
        <Button variant={variant} className="group/copy">
          <CopyButtonIcon icon={<CopyIcon />} copiedIcon={<CheckIcon />} />
          <span className="group-data-copied/copy:hidden">{label}</span>
          <span className="hidden group-data-copied/copy:inline">Đã sao chép</span>
        </Button>
      </CopyButton>
      {failed && (
        <p role="status" className="basis-full text-right text-sm leading-relaxed text-muted-foreground">
          Trình duyệt chặn sao chép. Hãy chọn đoạn văn bản để sao chép thủ công.
        </p>
      )}
    </>
  )
}

export function AgentGuide({ project, onClose }: { project?: Project; onClose: () => void }) {
  const [setup, setSetup] = useState<AgentSetup | null>(null)
  useEffect(() => {
    api<AgentSetup>('/agent-setup').then(setSetup, () => setSetup(null))
  }, [])
  const base = window.location.origin + '/api'
  const scope = project
    ? 'Làm việc trong dự án ' + project.id + ' (' + project.name + ').'
    : 'Chọn dự án có repoPath khớp với thư mục đang làm việc.'
  const prompt =
    'Dùng các tool MCP vibeboard nếu có; nếu không, đọc hướng dẫn tại ' +
    base +
    '/guide. ' +
    scope +
    ' Nhận việc trước khi làm. Khi làm xong, ghi kết quả và chuyển sang review để tôi duyệt.'
  // The MCP server already defaults to port 4317, so the URL is only spelled out for a custom port.
  const command =
    setup &&
    [
      'claude mcp add --scope user vibeboard',
      '-e VIBEBOARD_ACTOR=claude',
      ...(setup.apiUrl.endsWith(':4317') ? [] : ['-e VIBEBOARD_URL=' + setup.apiUrl]),
      '--',
      ...setup.mcpCommand.map(quote),
    ].join(' ')
  return (
    <OverlayLayout
      title="Hướng dẫn Agent"
      description="Kết nối Agent trên máy của bạn với bảng công việc."
      onClose={onClose}
      footer={
        <div className="action-row">
          <a href="#docs" onClick={onClose} className={cn(buttonVariants({ variant: 'link' }), 'mr-auto px-0')}>
            Tài liệu API
          </a>
          <CopyText content={prompt} label="Sao chép yêu cầu" />
        </div>
      }
    >
      <div className="grid gap-5">
        <section>
          <h3 className="detail-label">Yêu cầu cho Agent</h3>
          <blockquote className="rounded-lg border bg-muted/40 p-4 text-sm leading-relaxed wrap-anywhere">
            {prompt}
          </blockquote>
        </section>
        {command && (
          <section className="border-t pt-4">
            <h3 className="detail-label">Cài MCP cho Claude Code</h3>
            <p className="mb-3 text-sm leading-relaxed text-muted-foreground">
              Chạy lệnh này một lần trong Terminal. Mọi phiên Claude Code sau đó dùng được các tool như next_task,
              claim_task và hand_off. Với Codex hoặc Cursor, xem mục MCP trong tài liệu API.
            </p>
            <pre className="mb-3 overflow-x-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap wrap-anywhere">
              {command}
            </pre>
            <div className="action-row">
              <CopyText content={command} label="Sao chép lệnh" variant="outline" />
            </div>
          </section>
        )}
      </div>
    </OverlayLayout>
  )
}
