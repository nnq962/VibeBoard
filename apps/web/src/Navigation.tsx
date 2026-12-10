import { useEffect, useState, type MouseEvent } from 'react'
import { CopyButton, CopyButtonIcon } from '@animate-ui/react/primitives/buttons/copy'
import type { Project } from '@vibeboard/contracts'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem,
  SidebarRail, SidebarSeparator, SidebarTrigger, useSidebar,
} from '@/components/ui/sidebar'
import { version } from '../package.json'
import { AddIcon, BrandIcon, CheckIcon, CloseIcon, CopyIcon, FolderIcon, GuideIcon, ListIcon, ReviewIcon, SettingsIcon } from './icons'
import { ProjectSwatch, statusTones } from './presentation'
import { OverlayLayout } from './OverlayLayout'
import { api } from './workspace'
import { ThemeToggle } from './ui/ThemeToggle'

interface NavProps {
  projects: Project[]
  scope: string
  reviewCount: number
  onSelect: (scope: string) => void
  onCreate: (from: HTMLElement | null) => void
  onGuide: (from: HTMLElement | null) => void
}

export function Navigation({ projects, scope, reviewCount, onSelect, onCreate, onGuide }: NavProps) {
  const { isMobile, setOpenMobile } = useSidebar()
  function follow(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (isMobile) setOpenMobile(false)
    onSelect(id)
  }
  function launch(event: MouseEvent<HTMLButtonElement>, action: NavProps['onCreate']) {
    const trigger = isMobile ? document.querySelector<HTMLElement>('[data-slot="sidebar-trigger"]') : event.currentTarget
    if (isMobile) setOpenMobile(false)
    action(trigger)
  }
  const sections = [
    { id: 'all', label: 'Tất cả công việc', icon: ListIcon },
    { id: 'review', label: 'Chờ tôi duyệt', icon: ReviewIcon },
  ]
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="flex-row items-center">
        <SidebarMenu className="min-w-0 flex-1"><SidebarMenuItem>
          <SidebarMenuButton size="lg" tooltip={'VibeBoard v' + version}
            render={<a href="#all" aria-label="VibeBoard, tất cả công việc" onClick={e => follow(e, 'all')} />}>
            <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"><BrandIcon className="size-5!" /></div>
            <span className="grid text-left leading-tight">
              <span className="text-base font-semibold tracking-tight">VibeBoard</span>
              <span className="mt-0.5 font-mono text-xs text-muted-foreground" title="Phiên bản web">v{version}</span>
            </span>
          </SidebarMenuButton>
        </SidebarMenuItem></SidebarMenu>
        {isMobile && <Button size="icon-sm" variant="ghost" aria-label="Đóng điều hướng" onClick={() => setOpenMobile(false)}><CloseIcon /></Button>}
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Điều hướng công việc">
          <SidebarGroup>
            <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">Không gian làm việc</SidebarGroupLabel>
            <SidebarGroupContent><SidebarMenu>
              {sections.map(({ id, label, icon: Icon }) => (
                <SidebarMenuItem key={id}>
                  <SidebarMenuButton isActive={scope === id} tooltip={label}
                    render={<a href={'#' + id} aria-current={scope === id ? 'page' : undefined} aria-label={label} onClick={e => follow(e, id)} />}>
                    <Icon /><span>{label}</span>
                  </SidebarMenuButton>
                  {id === 'review' && reviewCount > 0 && <SidebarMenuBadge className={cn('rounded-md px-1.5', statusTones.review)} aria-label={reviewCount + ' công việc chờ duyệt'}>{reviewCount}</SidebarMenuBadge>}
                </SidebarMenuItem>
              ))}
            </SidebarMenu></SidebarGroupContent>
          </SidebarGroup>
          <SidebarGroup>
            <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">Dự án</SidebarGroupLabel>
            <SidebarGroupContent><SidebarMenu>
              {projects.map(project => (
                <SidebarMenuItem key={project.id}>
                  <SidebarMenuButton isActive={scope === project.id} tooltip={project.name}
                    render={<a href={'#' + project.id} aria-current={scope === project.id ? 'page' : undefined}
                      aria-label={project.name} onClick={e => follow(e, project.id)} />}>
                    <FolderIcon /><span className="min-w-0 flex-1 truncate">{project.name}</span>
                    {projects.length > 1 && project.color !== 'neutral' && <ProjectSwatch color={project.color} />}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              <SidebarMenuItem>
                <SidebarMenuButton tooltip="Thêm dự án" aria-label="Thêm dự án" className="text-muted-foreground" onClick={e => launch(e, onCreate)}>
                  <AddIcon /><span>Thêm dự án</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu></SidebarGroupContent>
          </SidebarGroup>
        </nav>
      </SidebarContent>
      <SidebarSeparator className="data-horizontal:w-auto" />
      <SidebarFooter>
        <SidebarMenu><SidebarMenuItem>
          <SidebarMenuButton tooltip="Hướng dẫn Agent" aria-label="Hướng dẫn Agent" onClick={e => launch(e, onGuide)}>
            <GuideIcon /><span>Hướng dẫn Agent</span>
          </SidebarMenuButton>
        </SidebarMenuItem></SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

export function WorkspaceBar({ project }: { project?: Project }) {
  const { isMobile, state, openMobile } = useSidebar()
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b px-4 sm:px-6">
      <SidebarTrigger aria-label="Bật/tắt thanh bên" aria-expanded={isMobile ? openMobile : state === 'expanded'} />
      <Separator orientation="vertical" className="data-vertical:h-4 data-vertical:self-center" />
      <div className="flex min-w-0 items-center gap-2.5 text-sm text-muted-foreground">
        {project ? <><FolderIcon className="size-4 shrink-0" /><span>Dự án</span><span aria-hidden className="opacity-50">/</span>
          <span className="truncate font-mono text-xs text-foreground">{project.id}</span></>
          : <><ListIcon className="size-4" /><span>Công việc</span></>}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <span className="font-mono text-xs text-muted-foreground md:hidden" title="Phiên bản web">v{version}</span>
        <ThemeToggle />
      </div>
    </header>
  )
}

export function ProjectHeader({ title, project, review, done, total, filteredCount, canAdd, onSettings, onAdd }: {
  title: string; project?: Project; review: boolean; done: number; total: number; filteredCount?: number;
  canAdd: boolean; onSettings: () => void; onAdd: () => void
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 grow basis-32">
        <h1 className="text-[1.85rem] leading-tight font-semibold tracking-tight wrap-anywhere sm:text-[2rem]">{title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
          <span role="status" className="tabular-nums">{filteredCount === undefined ? total : `Hiển thị ${filteredCount}/${total}`} công việc</span>
          {!review && total > 0 && <>
            <span aria-hidden>·</span>
            <Progress value={done} max={total} className="w-12" aria-label="Tiến độ hoàn tất" />
            <span>{done} hoàn tất</span>
          </>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {project && <Button variant="outline" size="icon" title="Cài đặt dự án" aria-label="Cài đặt dự án" onClick={onSettings}><SettingsIcon /></Button>}
        {canAdd && <Button onClick={onAdd} aria-label="Thêm công việc"><AddIcon /><span className="sm:hidden">Thêm</span><span className="hidden sm:inline">Thêm công việc</span></Button>}
      </div>
    </header>
  )
}

interface AgentSetup { apiUrl: string; mcpCommand: string[] }

const quote = (value: string) => /^[\w@%+=:,./-]+$/.test(value) ? value : "'" + value.replaceAll("'", "'\\''") + "'"

function CopyText({ content, label, variant }: { content: string; label: string; variant?: 'outline' }) {
  const [manualCopy, setManualCopy] = useState(false)
  return <>
    <CopyButton asChild content={content} onClick={event => { if (!event.currentTarget.hasAttribute('data-copied')) setManualCopy(true) }}
      onCopiedChange={copied => { if (copied) setManualCopy(false) }}>
      <Button variant={variant} className="group/copy">
        <CopyButtonIcon icon={<CopyIcon />} copiedIcon={<CheckIcon />} />
        <span className="group-data-copied/copy:hidden">{label}</span>
        <span className="hidden group-data-copied/copy:inline">Đã sao chép</span>
      </Button>
    </CopyButton>
    {manualCopy && <p role="status" className="basis-full text-right text-sm leading-relaxed text-muted-foreground">Bạn cũng có thể chọn đoạn văn bản để sao chép thủ công.</p>}
  </>
}

export function AgentGuide({ project, onClose }: { project?: Project; onClose: () => void }) {
  const [setup, setSetup] = useState<AgentSetup | null>(null)
  useEffect(() => { api<AgentSetup>('/agent-setup').then(setSetup, () => setSetup(null)) }, [])
  const base = window.location.origin + '/api'
  const scope = project ? 'Làm việc trong dự án ' + project.id + ' (' + project.name + ').' : 'Chọn dự án có repoPath khớp với thư mục đang làm việc.'
  const prompt = 'Dùng các tool MCP vibeboard nếu có; nếu không, đọc hướng dẫn tại ' + base + '/guide. ' + scope + ' Nhận việc trước khi làm. Khi làm xong, ghi kết quả và chuyển sang review để tôi duyệt.'
  // The MCP server already defaults to port 4317, so the URL is only spelled out for a custom port.
  const command = setup && ['claude mcp add --scope user vibeboard', '-e VIBEBOARD_ACTOR=claude',
    ...(setup.apiUrl.endsWith(':4317') ? [] : ['-e VIBEBOARD_URL=' + setup.apiUrl]), '--', ...setup.mcpCommand.map(quote)].join(' ')
  return (
    <OverlayLayout title="Hướng dẫn Agent" description="Kết nối Agent trên máy của bạn với bảng công việc." onClose={onClose}
      footer={<div className="action-row">
        <a href="/api/guide" target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: 'link' }), 'mr-auto px-0')}>Tài liệu API</a>
        <CopyText content={prompt} label="Sao chép yêu cầu" />
      </div>}>
      <div className="grid gap-5">
        <section>
          <h3 className="detail-label">Yêu cầu cho Agent</h3>
          <blockquote className="rounded-lg border bg-muted/40 p-4 text-sm leading-relaxed wrap-anywhere">{prompt}</blockquote>
        </section>
        {command && <section className="border-t pt-4">
          <h3 className="detail-label">Cài MCP cho Claude Code</h3>
          <p className="mb-3 text-sm leading-relaxed text-muted-foreground">
            Chạy lệnh này một lần trong Terminal. Mọi phiên Claude Code sau đó dùng được các tool như next_task, claim_task và hand_off. Với Codex hoặc Cursor, xem mục MCP trong tài liệu API.
          </p>
          <pre className="mb-3 overflow-x-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap wrap-anywhere">{command}</pre>
          <div className="action-row"><CopyText content={command} label="Sao chép lệnh" variant="outline" /></div>
        </section>}
      </div>
    </OverlayLayout>
  )
}
