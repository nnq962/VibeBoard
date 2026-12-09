import { useEffect, useRef, useState } from 'react'
import type { Assignee, Priority, Project, Status, Task } from '@vibeboard/contracts'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Kbd } from '@/components/ui/kbd'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Board } from './Board'
import { UsagePanel } from './UsagePanel'
import { TaskList, type TaskSort } from './TaskList'
import { ProjectEditor, TaskEditor } from './Editors'
import { AgentGuide, Navigation, ProjectHeader, WorkspaceBar } from './Navigation'
import { OverlayHost } from './OverlayLayout'
import { OwnerMark, PriorityMark, assigneeNames, priorityNames, statusNames } from './presentation'
import { Choice } from './ui/controls'
import { api, messageOf, useWorkspace } from './workspace'
import { AddIcon, BoardIcon, CheckIcon, CloseIcon, FilterIcon, FolderIcon, ListIcon, ReviewIcon, SearchIcon } from './icons'

type Panel = { kind: 'task'; task?: Task; status: Status } | { kind: 'project'; project?: Project } | { kind: 'guide' } | { kind: 'usage' }
interface PanelSession { panel: Panel; open: boolean; serial: number; returnTo: HTMLElement | null }
interface Filters { assignee: Assignee | 'all'; priority: Priority | 'all' }
const emptyFilters: Filters = { assignee: 'all', priority: 'all' }

function normalize(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLocaleLowerCase('vi')
}

function FilterMenu({ filters, onChange }: { filters: Filters; onChange: (next: Filters) => void }) {
  const [open, setOpen] = useState(false)
  const count = Number(filters.priority !== 'all') + Number(filters.assignee !== 'all')
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="outline" />}>
        <FilterIcon />Bộ lọc{count > 0 && <Badge variant="secondary">{count}</Badge>}
      </PopoverTrigger>
      <PopoverContent align="end" inert={!open} aria-hidden={!open || undefined} className="max-w-[calc(100vw-2rem)] gap-4 p-4">
        <PopoverTitle>Bộ lọc công việc</PopoverTitle>
        <Choice label="Phụ trách" value={filters.assignee} choices={{ all: 'Tất cả', ...assigneeNames }}
          icon={assignee => assignee !== 'all' && <OwnerMark assignee={assignee} />} onChange={assignee => onChange({ ...filters, assignee })} />
        <Choice label="Ưu tiên" value={filters.priority} choices={{ all: 'Tất cả', ...priorityNames }}
          icon={priority => priority !== 'all' && <PriorityMark priority={priority} />} onChange={priority => onChange({ ...filters, priority })} />
        <div className="flex justify-between gap-2">
          <Button size="sm" variant="ghost" disabled={!count} onClick={() => onChange(emptyFilters)}>Xóa bộ lọc</Button>
          <Button size="sm" onClick={() => setOpen(false)}>Xong</Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function App() {
  const { workspace, refresh, connectionError } = useWorkspace()
  const [locationScope, setLocationScope] = useState(() => location.hash.slice(1))
  const [view, setView] = useState('board')
  const [sort, setSort] = useState<TaskSort>(null)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  const [session, setSession] = useState<PanelSession | null>(null)
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const projects = workspace?.projects ?? []
  const allTasks = workspace?.tasks ?? []
  const project = projects.find(p => p.id === locationScope) ?? (!locationScope ? projects.find(p => !p.isDemo) ?? projects[0] : undefined)
  const review = locationScope === 'review'
  const scope = project?.id ?? (review ? 'review' : 'all')
  const pageTitle = project?.name ?? (review ? 'Chờ tôi duyệt' : 'Tất cả công việc')
  const inScope = allTasks.filter(task => project ? task.projectId === project.id : !review || task.status === 'review')
  const term = normalize(search.trim())
  const filtering = Boolean(term || filters.priority !== 'all' || filters.assignee !== 'all')
  const tasks = inScope.filter(task =>
    (!term || normalize([task.id, task.title, task.description].join(' ')).includes(term)) &&
    (filters.priority === 'all' || filters.priority === task.priority) && (filters.assignee === 'all' || filters.assignee === task.assignee))
  const panel = session?.panel

  function resetSearch() { setSearch(''); setFilters(emptyFilters) }
  function closePanel() { setSession(prev => prev?.open ? { ...prev, open: false } : prev) }
  function show(panel: Panel, from = document.activeElement instanceof HTMLElement ? document.activeElement : null) {
    setSession(prev => ({ panel, open: true, serial: (prev?.serial ?? 0) + 1, returnTo: from === document.body ? null : from }))
  }
  function navigate(next: string) {
    setLocationScope(next)
    resetSearch()
    closePanel()
    location.hash = next
  }
  function addTask(status: Status) { show(projects.length ? { kind: 'task', status } : { kind: 'project' }) }
  function openTask(task: Task, trigger: HTMLElement | null) { show({ kind: 'task', task, status: task.status }, trigger) }

  useEffect(() => {
    function handleHash() {
      setLocationScope(location.hash.slice(1))
      resetSearch()
      closePanel()
    }
    window.addEventListener('hashchange', handleHash)
    return () => window.removeEventListener('hashchange', handleHash)
  }, [])
  useEffect(() => {
    document.title = pageTitle === 'VibeBoard' ? pageTitle : pageTitle + ' · VibeBoard'
  }, [pageTitle])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 4200)
    return () => window.clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== '/' || event.altKey || event.metaKey || event.ctrlKey || session?.open) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, [contenteditable="true"], [role="dialog"], [role="listbox"], [role="menu"]')) return
      if (searchRef.current) { event.preventDefault(); searchRef.current.focus() }
    }
    document.addEventListener('keydown', focusSearch)
    return () => document.removeEventListener('keydown', focusSearch)
  }, [session?.open])

  async function move(task: Task, status: Status) {
    try {
      await api('/tasks/' + task.id, 'PATCH', { status, expectedVersion: task.version })
      setNotice({ text: task.id + ' đã chuyển sang ' + statusNames[status] + '.' })
    } catch (error) { setNotice({ text: messageOf(error), error: true }) }
    await refresh()
  }

  const controls = (
    <div className="task-tools flex items-center gap-2">
      <InputGroup className="w-48 max-w-full">
        <InputGroupInput ref={searchRef} type="search" aria-label="Tìm công việc" placeholder="Tìm công việc…" value={search} onChange={e => setSearch(e.target.value)} />
        <InputGroupAddon><SearchIcon /></InputGroupAddon>
        <InputGroupAddon align="inline-end">
          {search ? <InputGroupButton size="icon-xs" aria-label="Xóa tìm kiếm" onClick={() => { setSearch(''); searchRef.current?.focus() }}><CloseIcon /></InputGroupButton>
            : <Kbd aria-hidden>/</Kbd>}
        </InputGroupAddon>
      </InputGroup>
      <FilterMenu filters={filters} onChange={setFilters} />
    </div>
  )

  let empty
  if (!projects.length) {
    empty = <Empty className="empty-work">
      <EmptyHeader><EmptyMedia variant="icon"><FolderIcon /></EmptyMedia><EmptyTitle>Chưa có dự án</EmptyTitle></EmptyHeader>
      <EmptyContent><Button onClick={() => show({ kind: 'project' })}><AddIcon />Tạo dự án đầu tiên</Button></EmptyContent>
    </Empty>
  } else if (!inScope.length) {
    empty = <Empty className="empty-work"><EmptyHeader>
      <EmptyMedia variant="icon">{review ? <ReviewIcon /> : <ListIcon />}</EmptyMedia>
      <EmptyTitle>{review ? 'Đã duyệt hết công việc' : 'Chưa có công việc'}</EmptyTitle>
      {review && <EmptyDescription>Công việc Agent gửi duyệt sẽ xuất hiện ở đây.</EmptyDescription>}
    </EmptyHeader></Empty>
  } else if (!tasks.length) {
    empty = <Empty className="empty-work"><EmptyHeader><EmptyMedia variant="icon"><SearchIcon /></EmptyMedia>
      <EmptyTitle>Không tìm thấy công việc phù hợp</EmptyTitle></EmptyHeader>
      <EmptyContent><Button variant="outline" onClick={resetSearch}>Xóa tìm kiếm và bộ lọc</Button></EmptyContent></Empty>
  }

  return (
    <SidebarProvider defaultOpen={!document.cookie.split('; ').includes('sidebar_state=false')}>
      <a className="skip-link" href="#workspace-content" onClick={event => {
        event.preventDefault()
        document.getElementById('workspace-content')?.focus()
      }}>Đến bảng công việc</a>
      <Navigation projects={projects} scope={scope} reviewCount={allTasks.filter(task => task.status === 'review').length}
        onSelect={navigate} onCreate={from => show({ kind: 'project' }, from)} onGuide={from => show({ kind: 'guide' }, from)}
        onUsage={from => show({ kind: 'usage' }, from)} />
      <SidebarInset className="min-w-0">
        <WorkspaceBar project={project} />
        <div id="workspace-content" tabIndex={-1} className="workspace-content w-full min-w-0 p-4 pt-6 outline-none sm:p-6 sm:pt-8 xl:p-8 xl:pt-9">
          {connectionError && <Alert variant="destructive" className="mb-4"><AlertDescription>
            {connectionError}<Button size="sm" variant="outline" onClick={() => void refresh()}>Thử lại</Button>
          </AlertDescription></Alert>}
          {!workspace ? <p role="status" className="text-sm text-muted-foreground">{connectionError ? 'Chưa tải được dữ liệu.' : 'Đang tải công việc…'}</p> : <>
            <ProjectHeader title={pageTitle} project={project} review={review} done={inScope.filter(task => task.status === 'done').length}
              total={inScope.length} filteredCount={filtering ? tasks.length : undefined} canAdd={projects.length > 0}
              onSettings={() => show({ kind: 'project', project })} onAdd={() => addTask(review ? 'review' : 'todo')} />
            {!projects.length ? empty : review ? <section aria-label="Công việc chờ duyệt" className="mt-6">
              {inScope.length > 0 && <div className="task-toolbar justify-end">{controls}</div>}
              {empty ?? <TaskList tasks={tasks} sort={sort} onSort={setSort} onOpen={openTask} />}
            </section> : <Tabs value={view} onValueChange={next => { if (typeof next === 'string') setView(next) }} className="mt-7 min-w-0 gap-0">
              <div className="task-toolbar justify-between">
                <TabsList aria-label="Kiểu hiển thị">
                  <TabsTrigger value="board"><BoardIcon />Bảng Kanban</TabsTrigger>
                  <TabsTrigger value="list"><ListIcon />Danh sách</TabsTrigger>
                </TabsList>
                {inScope.length > 0 && controls}
              </div>
              <TabsContent value="board" className="min-w-0">{inScope.length > 0 && empty ? empty : <Board tasks={tasks} onOpen={openTask} onMove={move} onAdd={addTask} />}</TabsContent>
              <TabsContent value="list" className="min-w-0">{empty ?? <TaskList tasks={tasks} sort={sort} onSort={setSort} onOpen={openTask} />}</TabsContent>
            </Tabs>}
          </>}
        </div>
      </SidebarInset>
      {session && <OverlayHost key={session.serial} open={session.open} returnTo={session.returnTo}>
        {panel?.kind === 'task' && <TaskEditor task={panel.task} latestTask={allTasks.find(task => task.id === panel.task?.id)}
          projects={projects} initialProject={project?.id ?? projects[0]?.id ?? ''} status={panel.status} onClose={closePanel}
          onSaved={async text => { await refresh(); closePanel(); setNotice({ text }) }} />}
        {panel?.kind === 'project' && <ProjectEditor project={panel.project} projects={projects} onClose={closePanel} onSaved={async id => {
          await refresh(); navigate(id ?? 'all'); setNotice({ text: id ? 'Đã lưu dự án.' : 'Đã xóa dự án.' })
        }} />}
        {panel?.kind === 'guide' && <AgentGuide project={project} onClose={closePanel} />}
        {panel?.kind === 'usage' && <UsagePanel open={session.open} onClose={closePanel} />}
      </OverlayHost>}
      <div role="status" aria-live="polite" className="pointer-events-none fixed right-4 bottom-4 z-40 max-w-[calc(100%-2rem)]">
        {notice && <Alert role="presentation" variant={notice.error ? 'destructive' : 'default'} className="pointer-events-auto flex w-fit items-center gap-2 bg-popover py-2 shadow-sm">
          {!notice.error && <CheckIcon className="size-4 shrink-0" />}<span className="text-sm">{notice.text}</span>
          <Button variant="ghost" size="icon-xs" aria-label="Đóng thông báo" onClick={() => setNotice(null)}><CloseIcon /></Button></Alert>}
      </div>
    </SidebarProvider>
  )
}
