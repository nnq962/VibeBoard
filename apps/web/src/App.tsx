import emptyTasksArt from './assets/iconly/real/tasks-basic-11443.webp'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/base/buttons/button'
import { Notification } from '@/components/base/notification/notification'
import { SearchField } from '@/components/base/search-field/search-field'
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@/components/base/segmented-control/segmented-control'
import { cx } from '@/utils/cx'
import type { Assignee, Priority, Project, Status, Task } from '@vibeboard/contracts'
import { Board, TaskList } from './Board'
import { ProjectEditor, TaskEditor } from './Editors'
import { AgentGuide, MobileBar, ProjectHeader, Navigation } from './Navigation'
import { OverlayLayout } from './OverlayLayout'
import { Choice, assigneeNames, priorityNames, statusNames } from './presentation'
import { api, messageOf, useWorkspace } from './workspace'
import { AddIcon, BoardIcon, FilterIcon, ListIcon, SearchIcon, projectArt } from './icons'

type Overlay =
  | { kind: 'task'; task?: Task; status: Status }
  | { kind: 'project'; project?: Project }
  | { kind: 'guide' | 'filters' }

const emptyFilters = { assignee: 'all', priority: 'all' } as const
function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLocaleLowerCase('vi')
}
function readScope() {
  return location.hash.slice(1)
}

export function App() {
  const { workspace, refresh, connectionError } = useWorkspace()
  const [locationScope, setLocationScope] = useState(readScope)
  const [view, setView] = useState<'board' | 'list'>('board')
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<{
    assignee: Assignee | 'all'
    priority: Priority | 'all'
  }>(emptyFilters)
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const restoreMenuFocus = useRef(false)
  const [notice, setNotice] = useState('')
  const searchRef = useRef<HTMLDivElement>(null)
  const projects = workspace?.projects ?? []
  const allTasks = workspace?.tasks ?? []
  const project =
    projects.find((p) => p.id === locationScope) ??
    (!locationScope ? (projects.find((p) => !p.isDemo) ?? projects[0]) : undefined)
  const review = locationScope === 'review'
  const pageTitle = project?.name ?? (review ? 'Chờ tôi duyệt' : 'Tất cả công việc')
  const showList = review || view === 'list'
  const scope = project?.id ?? (review ? 'review' : 'all')
  const inScope = allTasks.filter((t) =>
    project ? t.projectId === project.id : !review || t.status === 'review',
  )
  const done = inScope.filter((t) => t.status === 'done').length
  const reviewCount = allTasks.filter((t) => t.status === 'review').length
  const activeFilters = Number(filters.priority !== 'all') + Number(filters.assignee !== 'all')
  const query = normalize(search.trim())
  const tasks = inScope.filter(
    (t) =>
      (!query || normalize([t.id, t.title, t.description].join(' ')).includes(query)) &&
      (filters.priority === 'all' || t.priority === filters.priority) &&
      (filters.assignee === 'all' || t.assignee === filters.assignee),
  )

  useEffect(() => {
    const change = () => {
      setLocationScope(readScope())
      setOverlay(null)
      setMobileOpen(false)
      setSearch('')
      setFilters(emptyFilters)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3800)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    if (!overlay && restoreMenuFocus.current) {
      restoreMenuFocus.current = false
      menuButton.current?.focus({ preventScroll: true })
    }
  }, [overlay])
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        overlay ||
        mobileOpen ||
        (event.target instanceof HTMLElement &&
          event.target.closest('input, textarea, [contenteditable="true"]'))
      )
        return
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault()
        searchRef.current?.querySelector('input')?.focus()
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [overlay, mobileOpen])
  useEffect(() => {
    document.title = pageTitle === 'VibeBoard' ? pageTitle : pageTitle + ' · VibeBoard'
  }, [pageTitle])

  function navigate(next: string) {
    setLocationScope(next)
    setSearch('')
    setFilters(emptyFilters)
    setOverlay(null)
    setMobileOpen(false)
    location.hash = next
  }
  function addTask(status: Status) {
    setOverlay(projects.length ? { kind: 'task', status } : { kind: 'project' })
  }
  function openNavOverlay(next: Overlay) {
    // A mobile drawer action disappears as its dialog opens.
    restoreMenuFocus.current = mobileOpen
    setMobileOpen(false)
    setOverlay(next)
  }
  function openTask(task: Task) {
    setOverlay({ kind: 'task', task, status: task.status })
  }
  async function move(task: Task, status: Status) {
    try {
      await api('/tasks/' + task.id, 'PATCH', { status, expectedVersion: task.version })
      setNotice(task.id + ' đã chuyển sang ' + statusNames[status] + '.')
    } catch (error) {
      setNotice(messageOf(error))
    }
    await refresh()
  }
  const close = () => setOverlay(null)
  const controls = (
    <div className="filter-controls">
      <div ref={searchRef} className="search-control">
        <SearchField
          size="small"
          shape="pill"
          fieldClassName="bg-background-secondary-default"
          aria-label="Tìm công việc"
          placeholder="Tìm công việc…"
          value={search}
          onChange={setSearch}
          icon={SearchIcon}
          clearLabel="Xóa tìm kiếm"
        />
      </div>
      <Button
        size="small"
        variant="secondary"
        leadingIcon={FilterIcon}
        onClick={() => setOverlay({ kind: 'filters' })}
      >
        {activeFilters ? 'Bộ lọc · ' + activeFilters : 'Bộ lọc'}
      </Button>
    </div>
  )
  let empty
  if (!projects.length)
    empty = (
      <div className="empty-panel">
        <img src={projectArt} alt="" width="80" height="80" className="size-20 object-contain" />
        <h2 className="text-headline-medium">Chưa có dự án</h2>
        <Button onClick={() => setOverlay({ kind: 'project' })}>Tạo dự án đầu tiên</Button>
      </div>
    )
  else if (!review && inScope.length === 0)
    empty = (
      <section className="first-task-panel">
        <img alt="" width="104" height="128" src={emptyTasksArt} className="h-28 w-auto" />
        <h2 className="mt-4 text-title-2-semibold">Chưa có công việc</h2>
        <p className="mt-1 max-w-sm text-body-regular text-text-secondary">
          Tạo một công việc và mô tả kết quả bạn muốn Agent bàn giao.
        </p>
        <Button className="mt-5" leadingIcon={AddIcon} onClick={() => addTask('todo')}>
          Thêm công việc
        </Button>
      </section>
    )
  else if ((query || activeFilters > 0) && tasks.length === 0)
    empty = (
      <div className="empty-panel">
        <SearchIcon className="size-8 text-foreground-icon-secondary" aria-hidden />
        <h2 className="text-headline-medium">Không tìm thấy công việc phù hợp</h2>
        <Button
          variant="secondary"
          size="small"
          onClick={() => {
            setFilters(emptyFilters)
            setSearch('')
          }}
        >
          Xóa tìm kiếm và bộ lọc
        </Button>
      </div>
    )

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#workspace-content"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('workspace-content')?.focus()
        }}
      >
        Đến bảng công việc
      </a>
      <Navigation
        projects={projects}
        scope={scope}
        reviewCount={reviewCount}
        connection={connectionError ? 'offline' : workspace ? 'connected' : 'connecting'}
        onSelect={navigate}
        onCreate={() => openNavOverlay({ kind: 'project' })}
        onGuide={() => openNavOverlay({ kind: 'guide' })}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />
      <main className="work-main" id="workspace-content" tabIndex={-1}>
        <MobileBar menuRef={menuButton} onMenu={() => setMobileOpen(true)} />
        {connectionError && (
          <div className="form-conflict" role="alert">
            <span>{connectionError}</span>
            <Button size="small" variant="secondary" onClick={() => void refresh()}>
              Thử lại
            </Button>
          </div>
        )}
        {!workspace ? (
          <p role="status" className="empty-panel text-body-regular">
            {connectionError ? 'Chưa tải được dữ liệu.' : 'Đang tải công việc…'}
          </p>
        ) : (
          <>
            <ProjectHeader
              title={pageTitle}
              project={project}
              review={review}
              done={done}
              total={inScope.length}
              hasProjects={projects.length > 0}
              onSettings={() => setOverlay({ kind: 'project', project })}
              onAdd={() => addTask(review ? 'review' : 'todo')}
            />
            {!projects.length || (!review && !inScope.length) ? (
              empty
            ) : (
              <section
                className={cx('workspace-views', showList && 'list-surface')}
                aria-label="Công việc"
              >
                <div className="board-controls">
                  {review ? (
                    <span className="text-body-medium text-text-secondary">
                      {tasks.length}
                      {tasks.length !== inScope.length && '/' + inScope.length} công việc
                    </span>
                  ) : (
                    <SegmentedControl
                      aria-label="Kiểu hiển thị"
                      selectedKeys={[view]}
                      onSelectionChange={(keys) => setView(keys.has('list') ? 'list' : 'board')}
                    >
                      <SegmentedControlItem
                        id="board"
                        aria-controls="workspace-tasks"
                        className="gap-1.5"
                      >
                        <BoardIcon className="size-4" aria-hidden />
                        Bảng Kanban
                      </SegmentedControlItem>
                      <SegmentedControlItem
                        id="list"
                        aria-controls="workspace-tasks"
                        className="gap-1.5"
                      >
                        <ListIcon className="size-4" aria-hidden />
                        Danh sách
                      </SegmentedControlItem>
                    </SegmentedControl>
                  )}
                  {controls}
                </div>
                <div id="workspace-tasks" className="view-panel">
                  {empty ??
                    (showList ? (
                      <TaskList tasks={tasks} review={review} onOpen={openTask} />
                    ) : (
                      <Board tasks={tasks} onOpen={openTask} onAdd={addTask} onMove={move} />
                    ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
      {overlay?.kind === 'task' && (
        <TaskEditor
          task={overlay.task}
          latestTask={allTasks.find((t) => t.id === overlay.task?.id)}
          projects={projects}
          initialProject={project?.id ?? projects[0]?.id ?? ''}
          status={overlay.status}
          onClose={close}
          onSaved={async (message) => {
            await refresh()
            close()
            setNotice(message)
          }}
        />
      )}
      {overlay?.kind === 'project' && (
        <ProjectEditor
          project={overlay.project}
          onClose={close}
          onSaved={async (id) => {
            await refresh()
            navigate(id ?? 'all')
            setNotice(id ? 'Đã lưu dự án.' : 'Đã xóa dự án.')
          }}
        />
      )}
      {overlay?.kind === 'guide' && <AgentGuide project={project} onClose={close} />}
      {overlay?.kind === 'filters' && (
        <OverlayLayout
          title="Bộ lọc công việc"
          onClose={close}
          footer={
            <div className="flex w-full justify-end gap-2">
              <Button variant="secondary" onClick={() => setFilters(emptyFilters)}>
                Xóa bộ lọc
              </Button>
              <Button onClick={close}>Xong</Button>
            </div>
          }
        >
          <div className="editor-fields">
            <Choice
              label="Phụ trách"
              value={filters.assignee}
              choices={{ all: 'Tất cả', ...assigneeNames }}
              onChange={(assignee) => setFilters((f) => ({ ...f, assignee }))}
            />
            <Choice
              label="Ưu tiên"
              value={filters.priority}
              choices={{ all: 'Tất cả', ...priorityNames }}
              onChange={(priority) => setFilters((f) => ({ ...f, priority }))}
            />
          </div>
        </OverlayLayout>
      )}
      {notice && (
        <div className="notice">
          <Notification
            key={notice}
            role="status"
            title={notice}
            closeLabel="Đóng thông báo"
            onDismiss={() => setNotice('')}
          />
        </div>
      )}
    </div>
  )
}
