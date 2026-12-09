import { useEffect, useState } from 'react'
import {
  DashboardNavRow,
  DashboardSidebar,
  type DashboardNavItem,
} from '@/components/application/dashboard/dashboard-sidebar'
import { Button, ButtonLink } from '@/components/base/buttons/button'
import { Counter } from '@/components/base/badges/counter'
import { Drawer } from '@/components/base/drawer/drawer'
import { Modal, ModalHeader, ModalBody, ModalFooter } from '@/components/base/modal/modal'
import { ProgressBar } from '@/components/base/progress/progress'
import type { Project } from '@vibeboard/contracts'
import {
  AddIcon,
  BrandIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  FolderIcon,
  GuideIcon,
  ListIcon,
  ReviewIcon,
  SettingsIcon,
  StorageIcon,
  projectArt,
} from './icons'
import { projectColorClass } from './presentation'

interface NavProps {
  projects: Project[]
  scope: string
  reviewCount: number
  online: boolean
  onSelect: (scope: string) => void
  onCreate: () => void
}

function WorkspaceNav({
  projects,
  scope,
  reviewCount,
  online,
  onSelect,
  onCreate,
  onClose,
}: NavProps & { onClose?: () => void }) {
  const main: DashboardNavItem[] = [
    { key: 'all', label: 'Tất cả công việc', icon: ListIcon, href: '#all' },
    { key: 'review', label: 'Chờ tôi duyệt', icon: ReviewIcon, href: '#review', badge: reviewCount },
  ]
  const row = (item: DashboardNavItem) => (
    <DashboardNavRow key={item.key} item={item} selected={scope === item.key} onSelect={onSelect} />
  )
  return (
    <DashboardSidebar
      header={
        <div className="flex items-center gap-2.5 px-3.5 py-4">
          <span className="brand-sign">
            <BrandIcon className="size-6" aria-hidden />
          </span>
          <span className="text-title-2-semibold text-text-primary">VibeBoard</span>
          {onClose && (
            <Button
              className="ms-auto"
              size="small"
              variant="ghost"
              iconOnly
              leadingIcon={CloseIcon}
              aria-label="Đóng điều hướng"
              onClick={onClose}
            />
          )}
        </div>
      }
      footer={
        <div className="mx-2 mb-1 flex items-center gap-3 border-t border-separator-border px-1.5 pt-4 pb-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
            <StorageIcon className="size-5 text-foreground-icon-secondary" aria-hidden />
          </span>
          <div>
            <p className="text-body-medium text-text-primary">Máy cá nhân</p>
            <p className="flex items-center gap-1.5 text-caption-1-regular text-text-secondary">
              <span aria-hidden className={online ? 'status-light online' : 'status-light'} />
              {online ? 'Đã kết nối SQLite' : 'Đang kết nối'}
            </p>
          </div>
        </div>
      }
    >
      <section className="space-y-1">
        <h2 className="nav-heading">Không gian làm việc</h2>
        {main.map(row)}
      </section>
      <section className="mt-7 space-y-1">
        <h2 className="nav-heading">Dự án</h2>
        {projects.map((p) =>
          row({
            key: p.id,
            label: p.name,
            href: '#' + p.id,
            icon: FolderIcon,
            iconClassName: projectColorClass[p.color],
          }),
        )}
        <Button
          className="new-project-link"
          size="small"
          variant="ghost"
          leadingIcon={AddIcon}
          onClick={onCreate}
        >
          Thêm dự án
        </Button>
      </section>
    </DashboardSidebar>
  )
}

export function Navigation({
  mobileOpen,
  onClose,
  ...props
}: NavProps & { mobileOpen: boolean; onClose: () => void }) {
  return (
    <>
      <aside className="desktop-nav">
        <WorkspaceNav {...props} />
      </aside>
      {mobileOpen && (
        <Drawer
          isOpen
          placement="start"
          size="sm"
          aria-label="Điều hướng"
          onOpenChange={(open) => {
            if (!open) onClose()
          }}
          className="p-0"
        >
          <WorkspaceNav {...props} onClose={onClose} />
        </Drawer>
      )}
    </>
  )
}

export function ProjectHeader({
  project,
  review,
  done,
  total,
  onSettings,
  onAdd,
  hasProjects,
}: {
  project?: Project
  review: boolean
  done: number
  total: number
  hasProjects: boolean
  onSettings: () => void
  onAdd: () => void
}) {
  const title = project?.name ?? (review ? 'Chờ tôi duyệt' : 'Tất cả công việc')
  const description = project
    ? project.description || project.repoPath
    : review
      ? 'Đọc kết quả Agent bàn giao và kiểm tra từng công việc.'
      : 'Công việc trong tất cả dự án của bạn.'
  const SectionIcon = review ? ReviewIcon : ListIcon
  return (
    <header className="project-header">
      <div className="project-intro">
        {project ? (
          <img className="project-art" src={projectArt} alt="" />
        ) : (
          <span className="overview-glyph">
            <SectionIcon className="size-9" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="project-name text-title-1-semibold lg:text-display-4-medium text-text-primary">
              {title}
            </h1>
            {project?.isDemo && (
              <span className="rounded-md border border-separator-border px-1.5 py-0.5 text-caption-2-medium text-text-secondary">
                Dự án mẫu
              </span>
            )}
          </div>
          {description && (
            <p className="project-description mt-1 text-body-regular text-text-secondary">
              {description}
            </p>
          )}
          {hasProjects && (total > 0 || review) && (
            <div className="mt-2.5 flex items-center gap-2 text-caption-1-medium text-text-secondary">
              {review ? (
                <>
                  <Counter>{total}</Counter> công việc cần duyệt
                </>
              ) : (
                <>
                  <ProgressBar
                    aria-label="Tiến độ hoàn tất"
                    value={done}
                    maxValue={total || 1}
                    size="sm"
                    className="w-14"
                  />
                  <span>
                    {done}/{total} hoàn tất
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>
      {hasProjects && (
        <div className="project-actions">
          {project && (
            <Button
              variant="secondary"
              iconOnly
              aria-label="Cài đặt dự án"
              title="Cài đặt dự án"
              leadingIcon={SettingsIcon}
              onClick={onSettings}
            />
          )}
          {(total > 0 || review) && (
            <Button leadingIcon={AddIcon} onClick={onAdd}>
              Thêm công việc
            </Button>
          )}
        </div>
      )}
    </header>
  )
}

export function AgentGuide({ project, onClose }: { project?: Project; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const base = window.location.origin + '/api'
  const prompt = `Đọc hướng dẫn tại ${base}/guide. ${project ? 'Làm việc trong dự án ' + project.id + ' (' + project.name + ').' : 'Liệt kê dự án tại ' + base + '/projects để chọn đúng dự án.'} Khi nhận một công việc, chuyển sang in_progress. Khi làm xong, ghi kết quả và chuyển sang review để tôi kiểm tra.`
  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => setCopied(false), 2200)
      return () => clearTimeout(timer)
    }
  }, [copied])
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }
  return (
    <Modal
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      aria-label="Hướng dẫn Agent"
    >
      <ModalHeader
        className="dialog-heading"
        title="Hướng dẫn Agent"
        closeLabel="Đóng"
        icon={GuideIcon}
        description="Sao chép yêu cầu này vào Agent đang chạy trên máy của bạn."
      />
      <ModalBody>
        <blockquote className="rounded-2xl border border-separator-border bg-background-secondary-default p-4 text-body-regular whitespace-pre-wrap break-words text-text-primary">
          {prompt}
        </blockquote>
        {failed && (
          <p role="status" className="mt-2">
            Chọn đoạn văn bản trên và sao chép bằng bàn phím.
          </p>
        )}
      </ModalBody>
      <ModalFooter>
        <ButtonLink variant="ghost" href="/api/guide" target="_blank" rel="noreferrer">
          Tài liệu API
        </ButtonLink>
        <Button leadingIcon={copied ? CheckIcon : CopyIcon} onClick={copy}>
          {copied ? 'Đã sao chép' : 'Sao chép yêu cầu'}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
