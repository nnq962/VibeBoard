import { searchable, type DocumentInfo, type Project, type Task } from '@vibeboard/contracts'
import { ActorName } from '@/components/app/ActorName'
import { ProjectMark } from '@/components/app/presentation'
import { Badge } from '@/components/ui/badge'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { DocsIcon, GuideIcon, SearchIcon } from '@/icons'
import { timeAgo } from '@/lib/time'
import type { OpenDocument } from './DocumentLinks'

/** Every document of a project, or of all, the latest changed first, with a box to find one by name or task. */
export function DocumentList({
  search,
  onSearchChange,
  documents,
  tasks,
  projects,
  suggestions,
  onContext,
  onOpen,
}: {
  search: string
  onSearchChange: (value: string) => void
  documents: DocumentInfo[]
  tasks: Task[]
  /** Named on each document when there are several. */
  projects: Project[]
  /** How many things Agents suggest for the project's context. */
  suggestions: number
  /** Opens the project's context, pinned above its documents; left out where several projects show. */
  onContext?: (trigger: HTMLElement | null) => void
  onOpen: OpenDocument
}) {
  const unreadTone = 'shrink-0 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
  const context = onContext && (
    <div className="relative flex items-center gap-3 rounded-xl border bg-muted/50 px-4 py-3 hover:bg-muted">
      <GuideIcon className="size-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          aria-haspopup="dialog"
          className="text-left text-sm font-medium after:absolute after:inset-0"
          onClick={(event) => onContext(event.currentTarget)}
        >
          Bối cảnh dự án
        </button>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {projects[0]?.context?.trim() ? 'Agent đọc mỗi khi nhận việc' : 'Chưa viết. Agent sẽ đọc mỗi khi nhận việc.'}
        </p>
      </div>
      {suggestions > 0 && (
        <Badge variant="secondary" className={unreadTone}>
          {suggestions} đề xuất
        </Badge>
      )}
    </div>
  )
  if (!documents.length)
    return (
      <div className="grid gap-3">
        {context}
        <Empty className="empty-work">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <DocsIcon />
            </EmptyMedia>
            <EmptyTitle>Chưa có tài liệu</EmptyTitle>
            <EmptyDescription>
              Khi bạn nhờ Agent viết báo cáo, kế hoạch hay bài viết, tài liệu sẽ nằm ở đây.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    )
  const titleOf = (id: string | null) => tasks.find((task) => task.id === id)?.title ?? ''
  const wanted = searchable(search.trim())
  const shown = documents.filter((document) =>
    searchable([document.title, document.taskId ?? '', titleOf(document.taskId)].join(' ')).includes(wanted),
  )
  return (
    <div className="grid gap-3">
      {context}
      <div className="relative sm:max-w-xs">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Tìm tài liệu"
          placeholder="Tìm tài liệu…"
          className="pl-8"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </div>
      {!shown.length && <p className="py-6 text-sm text-muted-foreground">Không tìm thấy tài liệu phù hợp.</p>}
      {shown.length > 0 && (
        <ul aria-label="Tài liệu" className="divide-y overflow-clip rounded-xl border bg-card">
          {shown.map((document) => {
            const project = projects.length > 1 ? projects.find((p) => p.id === document.projectId) : undefined
            return (
              <li key={document.id} className="relative flex items-center gap-3 px-4 py-3 hover:bg-muted/40">
                <DocsIcon className="size-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  {/* The button's hit area covers the whole row. */}
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    className="text-left text-sm font-medium wrap-anywhere after:absolute after:inset-0"
                    onClick={(event) => onOpen(document, event.currentTarget)}
                  >
                    {document.title}
                  </button>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    {project && (
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <ProjectMark color={project.color} className="size-4 [&_svg]:size-3!" />
                        <span className="truncate">{project.name}</span>
                      </span>
                    )}
                    {document.taskId && (
                      <span className="font-mono" title={titleOf(document.taskId)}>
                        {document.taskId}
                      </span>
                    )}
                    <ActorName actor={document.actor} />
                    <span>
                      sửa <time dateTime={document.updatedAt}>{timeAgo(document.updatedAt)}</time>
                    </span>
                  </div>
                </div>
                {document.openNotes > 0 && (
                  <Badge variant="secondary" className="shrink-0">
                    {document.openNotes} góp ý
                  </Badge>
                )}
                {document.unread && (
                  <Badge variant="secondary" className={unreadTone}>
                    Chưa đọc
                  </Badge>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
