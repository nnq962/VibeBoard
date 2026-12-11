import { useEffect, useState } from 'react'
import { MotionIcon } from '@/components/app/MotionIcon'
import type { DocumentInfo, Project, Status, Task } from '@vibeboard/contracts'
import { OverlayHost } from '@/components/app/OverlayLayout'
import { statusNames } from '@/components/app/presentation'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from '@/components/ui/toast'
import { AgentGuide } from '@/features/agent/AgentGuide'
import { AgentStatus } from '@/features/agent/AgentStatus'
import { DocsPage } from '@/features/docs/DocsPage'
import { QuestionCenter } from '@/features/questions/QuestionCenter'
import { DocumentList } from '@/features/documents/DocumentList'
import { DocumentPanel } from '@/features/documents/DocumentPanel'
import { ContextPanel } from '@/features/projects/ContextPanel'
import { ProjectForm } from '@/features/projects/ProjectForm'
import { ProjectHeader } from '@/features/projects/ProjectHeader'
import { Sidebar } from '@/features/shell/Sidebar'
import { NewVersion } from '@/features/system/NewVersion'
import { SystemPanel } from '@/features/system/SystemPanel'
import { SyncStatus } from '@/features/shell/SyncStatus'
import { StoragePanel } from '@/features/shell/StoragePanel'
import { WorkspaceBar } from '@/features/shell/WorkspaceBar'
import { WorkspaceEmpty, type EmptyKind } from '@/features/shell/WorkspaceEmpty'
import { Board } from '@/features/tasks/Board'
import { activeFilterCount, filterTasks } from '@/features/tasks/filters'
import { TaskList } from '@/features/tasks/TaskList'
import { ReviewInbox } from '@/features/tasks/ReviewInbox'
import { TaskPanel } from '@/features/tasks/TaskPanel'
import { TaskToolbar } from '@/features/tasks/TaskToolbar'
import { ActiveFilters, filterItems } from '@/features/tasks/ActiveFilters'
import { useHashScope } from '@/hooks/use-hash-scope'
import { useProjectView } from '@/hooks/use-project-view'
import { useDesktopAlerts, useWorkspaceNotifications } from '@/hooks/use-workspace-notifications'
import { useWorkspace } from '@/hooks/use-workspace'
import { BoardIcon, DocsIcon, ErrorIcon, ListIcon } from '@/icons'
import { messageOf } from '@/lib/api'

type Panel =
  | { kind: 'task'; task?: Task; status: Status }
  | { kind: 'project'; project?: Project }
  | { kind: 'guide' }
  | { kind: 'storage' }
  | { kind: 'system' }
  | { kind: 'context'; project: Project }
  | { kind: 'document'; document: DocumentInfo }
/** `serial` remounts the panel for each opening; `returnTo` gets focus back when it closes. */
interface PanelSession {
  panel: Panel
  open: boolean
  serial: number
  returnTo: HTMLElement | null
}

export function App() {
  const desktop = useDesktopAlerts()
  const { workspace, refresh, connectionError, failures, syncedAt, moveTask, moves } = useWorkspace(desktop.enabled)
  useWorkspaceNotifications(workspace, desktop.enabled)
  const [session, setSession] = useState<PanelSession | null>(null)

  function closePanel() {
    setSession((prev) => (prev?.open ? { ...prev, open: false } : prev))
  }
  function show(panel: Panel, from = document.activeElement instanceof HTMLElement ? document.activeElement : null) {
    setSession((prev) => ({
      panel,
      open: true,
      serial: (prev?.serial ?? 0) + 1,
      returnTo: from === document.body ? null : from,
    }))
  }
  const { scope: locationScope, navigate } = useHashScope(closePanel)

  const projects = workspace?.projects ?? []
  const allTasks = workspace?.tasks ?? []
  const project =
    projects.find((p) => p.id === locationScope) ??
    (!locationScope ? (projects.find((p) => !p.isDemo) ?? projects[0]) : undefined)
  // An API older than questions sends none.
  const questions = workspace?.questions ?? []
  const asking = new Set(questions.map((question) => question.taskId))
  const contextNotes = workspace?.contextNotes ?? []
  const documents = workspace?.documents ?? []
  const review = locationScope === 'review'
  const docs = locationScope === 'docs'
  const scope = project?.id ?? (review ? 'review' : docs ? 'docs' : 'all')
  const {
    search,
    filters,
    setSearch,
    setFilters,
    resetSearch,
    view,
    setView,
    sort,
    setSort,
    documentSearch,
    setDocumentSearch,
  } = useProjectView(workspace ? scope : null)
  const pageTitle = project?.name ?? (review ? 'Chờ tôi duyệt' : docs ? 'Tài liệu API' : 'Tất cả công việc')
  const inScope = allTasks.filter((task) =>
    project ? task.projectId === project.id : !review || task.status === 'review' || asking.has(task.id),
  )
  const filtering = Boolean(search.trim()) || activeFilterCount(filters) > 0
  const tasks = filterTasks(inScope, search, filters)
  const docsInScope = documents.filter((document) => !project || document.projectId === project.id)
  const suggestions = contextNotes.filter((note) => note.projectId === project?.id).length
  const panel = session?.panel

  function addTask(status: Status) {
    show(projects.length ? { kind: 'task', status } : { kind: 'project' })
  }
  function openTask(task: Task, trigger: HTMLElement | null) {
    show({ kind: 'task', task, status: task.status }, trigger)
  }
  function openTaskById(id: string, trigger: HTMLElement | null) {
    const task = allTasks.find((item) => item.id === id)
    if (task) openTask(task, trigger)
    else toast.add({ type: 'error', title: 'Công việc ' + id + ' đã bị xóa.' })
  }
  function openDocument(document: DocumentInfo, trigger: HTMLElement | null) {
    show({ kind: 'document', document }, trigger)
  }
  async function answered(message: string) {
    await refresh()
    toast.add({ type: 'success', title: message })
  }
  async function move(task: Task, status: Status, before: string | null) {
    const changesLane = status !== task.status
    try {
      await moveTask(task, status, before)
      // A new place in the same lane shows for itself; a new lane is worth saying.
      if (changesLane) toast.add({ type: 'success', title: task.id + ' đã chuyển sang ' + statusNames[status] + '.' })
    } catch (error) {
      toast.add({
        type: 'error',
        priority: 'high',
        title: (changesLane ? 'Chưa chuyển được ' : 'Chưa sắp xếp được ') + task.id,
        description: messageOf(error),
      })
      void refresh()
    }
  }

  useEffect(() => {
    document.title = pageTitle === 'VibeBoard' ? pageTitle : pageTitle + ' · VibeBoard'
  }, [pageTitle])

  const toolbar = (
    <TaskToolbar
      search={search}
      onSearchChange={setSearch}
      filters={filters}
      onFiltersChange={setFilters}
      shortcut={!session?.open}
      milestones={(workspace?.milestones ?? []).filter((m) => !project || m.projectId === project.id)}
      labels={(workspace?.labels ?? []).filter((l) => !project || l.projectId === project.id)}
    />
  )
  const emptyKind: EmptyKind | undefined = !projects.length
    ? 'no-projects'
    : !inScope.length
      ? review
        ? 'review-clear'
        : 'no-tasks'
      : !tasks.length
        ? 'no-matches'
        : undefined
  const empty = emptyKind && (
    <WorkspaceEmpty
      kind={emptyKind}
      criteria={filterItems(search, filters)
        .map((item) => item.label)
        .join(' · ')}
      onCreateProject={() => show({ kind: 'project' })}
      onClearSearch={resetSearch}
    />
  )
  const activeFilters = (
    <ActiveFilters search={search} filters={filters} onSearch={setSearch} onChange={setFilters} onClear={resetSearch} />
  )

  return (
    // Plain hover colours in the sidebar: Animate UI's animated highlight faded and slid between rows, which read as the
    // sidebar blinking between two colours.
    <SidebarProvider animateOnHover={false} defaultOpen={!document.cookie.split('; ').includes('sidebar_state=false')}>
      <a
        className="skip-link"
        href="#workspace-content"
        onClick={(event) => {
          event.preventDefault()
          document.getElementById('workspace-content')?.focus()
        }}
      >
        Đến bảng công việc
      </a>
      <Sidebar
        projects={projects}
        scope={scope}
        reviewCount={allTasks.filter((task) => task.status === 'review').length}
        questionCount={questions.length}
        onSelect={navigate}
        onCreate={(from) => show({ kind: 'project' }, from)}
        onGuide={(from) => show({ kind: 'guide' }, from)}
        onStorage={(from) => show({ kind: 'storage' }, from)}
        onSystem={(from) => show({ kind: 'system' }, from)}
      />
      <SidebarInset className="min-w-0">
        <WorkspaceBar
          project={project}
          docs={docs}
          status={
            <>
              <QuestionCenter questions={questions} tasks={allTasks} onOpenTask={openTaskById} onAnswered={answered} />
              {workspace && (
                <AgentStatus
                  agents={workspace.agents}
                  questions={questions}
                  activity={workspace.activity}
                  tasks={allTasks}
                  onOpenTask={openTaskById}
                  onGuide={(from) => show({ kind: 'guide' }, from)}
                />
              )}
              <NewVersion server={workspace?.version} />
              <SyncStatus syncedAt={syncedAt} error={connectionError} onRetry={refresh} />
            </>
          }
        />
        <div
          id="workspace-content"
          tabIndex={-1}
          className="workspace-content w-full min-w-0 p-4 pt-6 outline-none sm:p-6 sm:pt-8 xl:p-8 xl:pt-9"
        >
          {connectionError && (!workspace || failures >= 3) && (
            <Alert variant="destructive" className="mb-4">
              <ErrorIcon />
              <AlertTitle>
                {workspace ? 'Chưa cập nhật được bảng công việc' : 'Chưa tải được bảng công việc'}
              </AlertTitle>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <p>{connectionError}</p>
                <Button size="sm" variant="outline" onClick={() => void refresh()}>
                  Thử lại
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {docs ? (
            <DocsPage />
          ) : !workspace ? (
            !connectionError && (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <MotionIcon name="loading" mode="loop" className="size-4" />
                Đang tải công việc…
              </p>
            )
          ) : (
            <>
              <ProjectHeader
                title={pageTitle}
                project={project}
                review={review}
                done={inScope.filter((task) => task.status === 'done').length}
                total={inScope.length}
                filteredCount={filtering ? tasks.length : undefined}
                canAdd={projects.length > 0}
                onSettings={() => show({ kind: 'project', project })}
                onAdd={() => addTask(review ? 'review' : 'todo')}
              />
              {!projects.length ? (
                empty
              ) : review ? (
                <section className="mt-6">
                  {(desktop.supported || inScope.length > 0) && (
                    <div className="task-toolbar justify-between">
                      {desktop.supported && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-muted-foreground"
                          aria-pressed={desktop.enabled}
                          onClick={() => void desktop.toggle()}
                        >
                          <span
                            aria-hidden
                            className={
                              'size-2 rounded-full ' + (desktop.enabled ? 'bg-emerald-500' : 'border border-current')
                            }
                          />
                          Báo ngoài tab
                        </Button>
                      )}
                      {inScope.length > 0 && toolbar}
                    </div>
                  )}
                  {activeFilters}
                  {empty ?? (
                    <ReviewInbox
                      tasks={tasks}
                      projects={projects}
                      handoffs={workspace.handoffs}
                      questions={questions}
                      documents={documents}
                      onOpenDocument={openDocument}
                      showProject={projects.length > 1}
                      onOpen={openTask}
                      onStale={() => void refresh()}
                      onSettled={async (message) => {
                        await refresh()
                        toast.add({ type: 'success', title: message })
                      }}
                    />
                  )}
                </section>
              ) : (
                <Tabs
                  value={view}
                  onValueChange={(next) => {
                    if (typeof next === 'string') setView(next)
                  }}
                  className="mt-7 min-w-0 gap-0"
                >
                  <div className="task-toolbar justify-between">
                    <TabsList aria-label="Kiểu hiển thị">
                      <TabsTrigger value="board">
                        <BoardIcon className="hidden sm:block" />
                        <span>
                          <span className="sr-only sm:not-sr-only sm:whitespace-pre">Bảng </span>Kanban
                        </span>
                      </TabsTrigger>
                      <TabsTrigger value="list">
                        <ListIcon className="hidden sm:block" />
                        Danh sách
                      </TabsTrigger>
                      <TabsTrigger value="documents">
                        <DocsIcon className="hidden sm:block" />
                        Tài liệu
                        {docsInScope.length > 0 && (
                          <span className="text-xs text-muted-foreground tabular-nums">{docsInScope.length}</span>
                        )}
                        {(suggestions > 0 || docsInScope.some((document) => document.unread)) && (
                          <span className="size-1.5 rounded-full bg-amber-500">
                            <span className="sr-only">, có nội dung mới</span>
                          </span>
                        )}
                      </TabsTrigger>
                    </TabsList>
                    {inScope.length > 0 && view !== 'documents' && toolbar}
                  </div>
                  {view !== 'documents' && activeFilters}
                  <TabsContent value="documents" className="min-w-0">
                    <DocumentList
                      search={documentSearch}
                      onSearchChange={setDocumentSearch}
                      documents={docsInScope}
                      tasks={allTasks}
                      projects={project ? [project] : projects}
                      suggestions={suggestions}
                      onContext={project && ((from) => show({ kind: 'context', project }, from))}
                      onOpen={openDocument}
                    />
                  </TabsContent>
                  <TabsContent value="board" className="min-w-0">
                    {inScope.length > 0 && empty ? (
                      empty
                    ) : (
                      <Board
                        scope={scope}
                        tasks={tasks}
                        moves={moves}
                        returns={workspace.returns}
                        questions={questions}
                        connected={new Set(workspace.agents.map((agent) => agent.actor))}
                        labels={workspace.labels}
                        onOpen={openTask}
                        onMove={move}
                        onAdd={addTask}
                      />
                    )}
                  </TabsContent>
                  <TabsContent value="list" className="min-w-0">
                    {empty ?? <TaskList tasks={tasks} sort={sort} onSort={setSort} onOpen={openTask} />}
                  </TabsContent>
                </Tabs>
              )}
            </>
          )}
        </div>
      </SidebarInset>
      {session && (
        <OverlayHost key={session.serial} open={session.open} returnTo={session.returnTo}>
          {panel?.kind === 'task' && (
            <TaskPanel
              task={panel.task}
              latestTask={allTasks.find((task) => task.id === panel.task?.id)}
              projects={projects}
              milestones={workspace?.milestones ?? []}
              labels={workspace?.labels ?? []}
              questions={questions.filter((question) => question.taskId === panel.task?.id)}
              documents={documents.filter((document) => document.taskId === panel.task?.id)}
              onOpenDocument={openDocument}
              onAnswered={answered}
              initialProject={project?.id ?? projects[0]?.id ?? ''}
              status={panel.status}
              onClose={closePanel}
              onSaved={async (text) => {
                await refresh()
                closePanel()
                toast.add({ type: 'success', title: text })
              }}
            />
          )}
          {panel?.kind === 'project' && (
            <ProjectForm
              project={panel.project ? (projects.find((p) => p.id === panel.project!.id) ?? panel.project) : undefined}
              projects={projects}
              milestones={workspace?.milestones ?? []}
              labels={workspace?.labels ?? []}
              onChanged={refresh}
              hasTasks={allTasks.some((task) => task.projectId === panel.project?.id)}
              onImported={async ({ tasks, createdMilestones, createdLabels }) => {
                await refresh()
                closePanel()
                const extras = [
                  createdMilestones.length && `${createdMilestones.length} mốc`,
                  createdLabels.length && `${createdLabels.length} nhãn`,
                ].filter(Boolean)
                toast.add({
                  type: 'success',
                  title: `Đã nhập ${tasks} công việc.`,
                  description: extras.length ? 'Tạo thêm ' + extras.join(' và ') + '.' : undefined,
                })
              }}
              onClose={closePanel}
              onSaved={async (id) => {
                await refresh()
                navigate(id ?? 'all')
                toast.add({ type: 'success', title: id ? 'Đã lưu dự án.' : 'Đã xóa dự án.' })
              }}
            />
          )}
          {panel?.kind === 'document' && (
            <DocumentPanel
              opened={panel.document}
              latest={documents.find((document) => document.id === panel.document.id)}
              onOpenTask={openTaskById}
              onChanged={refresh}
              onClose={closePanel}
            />
          )}
          {panel?.kind === 'context' && (
            <ContextPanel
              project={projects.find((p) => p.id === panel.project.id) ?? panel.project}
              notes={contextNotes.filter((note) => note.projectId === panel.project.id)}
              onChanged={refresh}
              onClose={closePanel}
            />
          )}
          {panel?.kind === 'system' && <SystemPanel onClose={closePanel} />}
          {panel?.kind === 'storage' && <StoragePanel projects={projects} onChanged={refresh} onClose={closePanel} />}
          {panel?.kind === 'guide' && <AgentGuide project={project} onClose={closePanel} />}
        </OverlayHost>
      )}
    </SidebarProvider>
  )
}
