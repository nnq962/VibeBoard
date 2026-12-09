import { useEffect, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { HStack, VStack } from '@astryxdesign/core/Layout'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import {
  Check,
  ChevronRight,
  Columns3,
  Folder,
  Folders,
  List,
  Menu,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Terminal,
  X,
} from 'lucide-react'
import type { Assignee, Priority, Project, Status, Task } from '@vibeboard/contracts'
import { Board, TaskList } from './Board'
import { ProjectEditor, TaskEditor } from './Editors'
import { AgentGuide, Hero, Navigation } from './Navigation'
import { Choice, assigneeNames, priorityNames, statusNames } from './presentation'
import { api, messageOf, useWorkspace } from './workspace'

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
  const [filters, setFilters] = useState<{ assignee: Assignee | 'all'; priority: Priority | 'all' }>(
    emptyFilters,
  )
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const projects = workspace?.projects ?? []
  const allTasks = workspace?.tasks ?? []
  const project =
    projects.find((p) => p.id === locationScope) ??
    (!locationScope ? (projects.find((p) => !p.isDemo) ?? projects[0]) : undefined)
  const review = locationScope === 'review'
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
    const handler = (event: KeyboardEvent) => {
      if (
        overlay ||
        (event.target instanceof HTMLElement &&
          event.target.closest('input, textarea, [contenteditable="true"]'))
      )
        return
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [overlay])
  useEffect(() => {
    document.title =
      (project?.name ?? (review ? 'Chờ tôi duyệt' : 'Không gian làm việc')) + ' · VibeBoard'
  }, [project?.name, review])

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
  const list = review || view === 'list'
  return (
    <section className="app-shell">
      <a
        href="#workspace-content"
        className="skip-link"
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
        online={Boolean(workspace && !connectionError)}
        onCreate={() => {
          setMobileOpen(false)
          setOverlay({ kind: 'project' })
        }}
        onSelect={navigate}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />
      <main id="workspace-content" className="main" tabIndex={-1}>
        <header className="topbar">
          <HStack vAlign="center" gap={2} className="breadcrumbs">
            <Button
              label="Mở điều hướng"
              className="mobile-menu"
              variant="ghost"
              size="sm"
              isIconOnly
              icon={<Menu size={19} />}
              onClick={() => setMobileOpen(true)}
            />
            <Folders className="breadcrumb-icon" size={16} />
            <Text color="secondary">Workspace</Text>
            <ChevronRight size={13} />
            <Text weight="semibold" maxLines={1}>
              {project ? 'Bảng dự án' : review ? 'Chờ tôi duyệt' : 'Tất cả công việc'}
            </Text>
          </HStack>
          <Button
            className="guide-button"
            label="Hướng dẫn Agent"
            icon={<Terminal size={15} />}
            size="sm"
            onClick={() => setOverlay({ kind: 'guide' })}
          />
        </header>

        {connectionError && (
          <HStack vAlign="center" gap={2} className="network-error" role="alert">
            <Text>{connectionError}</Text>
            <Button size="sm" label="Thử lại" onClick={() => void refresh()} />
          </HStack>
        )}
        {!workspace ? (
          <Text role="status" className="empty-list">
            {connectionError ? 'Chưa tải được workspace.' : 'Đang tải bảng công việc…'}
          </Text>
        ) : (
          <VStack className="workspace-content">
            <Hero project={project} review={review} done={done} total={inScope.length} />
            <HStack vAlign="center" hAlign="between" gap={2} className="view-toolbar">
              <HStack gap={1} className="view-switch" role="group" aria-label="Kiểu hiển thị">
                {!review && (
                  <Button
                    label="Bảng Kanban"
                    variant="ghost"
                    size="sm"
                    aria-pressed={!list}
                    className={!list ? 'view-active' : ''}
                    icon={<Columns3 size={15} />}
                    onClick={() => setView('board')}
                  />
                )}
                <Button
                  label="Danh sách"
                  variant="ghost"
                  size="sm"
                  aria-pressed={list}
                  className={list ? 'view-active' : ''}
                  icon={<List size={16} />}
                  onClick={() => setView('list')}
                />
              </HStack>
              <HStack gap={2} vAlign="center">
                {project && (
                  <Button
                    label="Cài đặt dự án"
                    variant="ghost"
                    size="sm"
                    isIconOnly
                    icon={<Settings2 size={17} />}
                    onClick={() => setOverlay({ kind: 'project', project })}
                  />
                )}
                <Button
                  label={projects.length ? 'Thêm công việc' : 'Tạo dự án'}
                  variant="primary"
                  className="primary-action"
                  icon={<Plus size={16} />}
                  onClick={() => addTask(review ? 'review' : 'todo')}
                />
              </HStack>
            </HStack>
            <HStack vAlign="center" hAlign="between" gap={2} className="board-toolbar">
              <HStack vAlign="center" gap={2} className="work-count">
                <Text weight="semibold">Công việc</Text>
                <Text className="total-count">{tasks.length}</Text>
              </HStack>
              <HStack vAlign="center" gap={2} className="filter-controls">
                <TextInput
                  label="Tìm công việc"
                  isLabelHidden
                  value={search}
                  onChange={setSearch}
                  ref={searchRef}
                  placeholder="Tìm công việc…"
                  size="sm"
                  startIcon={<Search size={15} />}
                  hasClear
                  containerClassName="search-input"
                />
                <Button
                  label={activeFilters ? 'Bộ lọc · ' + activeFilters : 'Bộ lọc'}
                  icon={<SlidersHorizontal size={15} />}
                  size="sm"
                  className={'filter-button ' + (activeFilters ? 'active' : '')}
                  onClick={() => setOverlay({ kind: 'filters' })}
                />
              </HStack>
            </HStack>
            {(activeFilters > 0 || query) && tasks.length === 0 ? (
              <HStack className="no-results" vAlign="center" gap={2}>
                <Text>Không tìm thấy công việc phù hợp.</Text>
                <Button
                  label="Xóa tìm kiếm và bộ lọc"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setFilters(emptyFilters)
                    setSearch('')
                  }}
                />
              </HStack>
            ) : !projects.length ? (
              <VStack vAlign="center" hAlign="center" gap={3} className="empty-workspace">
                <Folder size={28} />
                <Text>Thêm dự án đầu tiên để bắt đầu tạo công việc.</Text>
                <Button label="Tạo dự án đầu tiên" onClick={() => setOverlay({ kind: 'project' })} />
              </VStack>
            ) : list ? (
              <TaskList tasks={tasks} onOpen={openTask} />
            ) : (
              <Board tasks={tasks} onOpen={openTask} onAdd={addTask} onMove={move} />
            )}
          </VStack>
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
          onSaved={async () => {
            await refresh()
            close()
            setNotice('Đã cập nhật bảng công việc.')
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
        <Dialog isOpen width={360} padding={0} onOpenChange={close} aria-label="Bộ lọc công việc">
          <DialogHeader title="Bộ lọc công việc" onOpenChange={close} hasDivider />
          <VStack padding={5} gap={4}>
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
            <HStack gap={2} hAlign="end">
              <Button label="Xóa bộ lọc" onClick={() => setFilters(emptyFilters)} />
              <Button label="Xong" variant="primary" icon={<Check size={15} />} onClick={close} />
            </HStack>
          </VStack>
        </Dialog>
      )}
      {notice && (
        <HStack className="notice" gap={3} vAlign="center" role="status">
          <Text color="inherit">{notice}</Text>
          <Button
            label="Đóng thông báo"
            size="sm"
            isIconOnly
            variant="ghost"
            icon={<X size={14} />}
            onClick={() => setNotice('')}
          />
        </HStack>
      )}
    </section>
  )
}
