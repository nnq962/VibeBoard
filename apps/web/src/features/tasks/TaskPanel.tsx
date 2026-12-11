import { useState } from 'react'
import type { DocumentInfo, Label, Milestone, Project, Question, Status, Task } from '@vibeboard/contracts'
import type { OpenDocument } from '@/features/documents/DocumentLinks'
import { TaskDetail } from './TaskDetail'
import { TaskForm } from './TaskForm'

/**
 * The task drawer. An existing task opens read-only and switches to the form on "Chỉnh sửa"; a new task opens the form.
 * `task` is the version that was opened, `latestTask` the one the board currently has.
 */
export function TaskPanel({
  task,
  latestTask,
  projects,
  milestones,
  labels,
  questions,
  documents,
  onOpenDocument,
  initialProject,
  status,
  onAnswered,
  onSaved,
  onClose,
}: {
  task?: Task
  latestTask?: Task
  projects: Project[]
  milestones: Milestone[]
  labels: Label[]
  /** Open questions on this task. */
  questions: Question[]
  /** Documents written for this task. */
  documents: DocumentInfo[]
  onOpenDocument: OpenDocument
  initialProject: string
  status: Status
  onAnswered: (message: string) => Promise<void>
  onSaved: (message: string) => Promise<void>
  onClose: () => void
}) {
  const [editing, setEditing] = useState(!task)
  const [baseline, setBaseline] = useState(task)
  const reload = () => {
    if (latestTask) setBaseline(latestTask)
  }

  if (baseline && !editing)
    return (
      <TaskDetail
        task={baseline}
        latestTask={latestTask}
        projectName={projects.find((p) => p.id === baseline.projectId)?.name}
        labels={labels}
        questions={questions}
        documents={documents}
        onOpenDocument={onOpenDocument}
        onAnswered={onAnswered}
        onEdit={() => setEditing(true)}
        onReload={reload}
        onSaved={onSaved}
        onClose={onClose}
      />
    )
  return (
    // A reload starts the form again from the latest version.
    <TaskForm
      key={baseline?.version}
      task={baseline}
      latestTask={latestTask}
      projects={projects}
      milestones={milestones}
      labels={labels}
      initialProject={initialProject}
      status={status}
      onReload={reload}
      onSaved={onSaved}
      onClose={onClose}
    />
  )
}
