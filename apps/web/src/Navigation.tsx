import { useEffect, useState, type Ref } from 'react'
import {
  DashboardNavRow,
  DashboardSidebar,
  type DashboardNavItem,
} from '@/components/application/dashboard/dashboard-sidebar'
import { Button, ButtonLink } from '@/components/base/buttons/button'
import { Drawer } from '@/components/base/drawer/drawer'
import { Modal, ModalHeader, ModalBody, ModalFooter } from '@/components/base/modal/modal'
import { ProgressCircle } from '@/components/base/progress/progress'
import { cx } from '@/utils/cx'
import type { Project } from '@vibeboard/contracts'
import { version as webVersion } from '../package.json'
import {
  AddIcon,
  BrandIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  FolderIcon,
  GuideIcon,
  ListIcon,
  MenuIcon,
  ProjectIcon,
  ReviewIcon,
  SettingsIcon,
} from './icons'
import { projectColorClass } from './presentation'

interface NavProps {
  projects: Project[]
  scope: string
  reviewCount: number
  connection: 'connected' | 'connecting' | 'offline'
  onSelect: (scope: string) => void
  onCreate: () => void
  onGuide: () => void
}

function WebVersion() {
  return (
    <span className="web-version" title="Phiên bản web">
      <span className="sr-only">Phiên bản web </span>v{webVersion}
    </span>
  )
}

export function MobileBar({
  menuRef,
  onMenu,
}: {
  menuRef: Ref<HTMLButtonElement>
  onMenu: () => void
}) {
  return (
    <div className="mobile-bar">
      <Button
        ref={menuRef}
        variant="ghost"
        size="small"
        iconOnly
        leadingIcon={MenuIcon}
        aria-label="Mở điều hướng"
        onClick={onMenu}
      />
      <span className="text-body-semibold text-text-primary">VibeBoard</span>
      <WebVersion />
    </div>
  )
}

function WorkspaceNav({
  projects,
  scope,
  reviewCount,
  connection,
  onSelect,
  onCreate,
  onGuide,
  onClose,
}: NavProps & { onClose?: () => void }) {
  const main: DashboardNavItem[] = [
    { key: 'all', label: 'Tất cả công việc', icon: ListIcon, href: '#all' },
    {
      key: 'review',
      label: 'Chờ tôi duyệt',
      icon: ReviewIcon,
      href: '#review',
      badge: reviewCount,
    },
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
        <div className="nav-footer">
          <Button
            variant="ghost"
            size="small"
            className="nav-utility"
            leadingIcon={GuideIcon}
            onClick={onGuide}
          >
            Hướng dẫn Agent
          </Button>
          <div className="nav-build">
            <span className="inline-flex items-center gap-2">
              <span aria-hidden className="status-light" data-state={connection} />
              {
                {
                  connected: 'Đã kết nối SQLite',
                  connecting: 'Đang kết nối',
                  offline: 'Mất kết nối',
                }[connection]
              }
            </span>
            <WebVersion />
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
  title,
  project,
  review,
  done,
  total,
  onSettings,
  onAdd,
  hasProjects,
}: {
  title: string
  project?: Project
  review: boolean
  done: number
  total: number
  hasProjects: boolean
  onSettings: () => void
  onAdd: () => void
}) {
  const SectionIcon = project ? ProjectIcon : review ? ReviewIcon : ListIcon
  return (
    <header className="project-header">
      <div className="project-intro">
        <span
          className={cx(
            'project-symbol',
            project ? projectColorClass[project.color] : 'text-foreground-icon-secondary',
          )}
        >
          <SectionIcon className="size-6" aria-hidden />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="project-name">{title}</h1>
            {project && (
              <Button
                variant="ghost"
                size="small"
                iconOnly
                className="project-settings"
                aria-label="Cài đặt dự án"
                title="Cài đặt dự án"
                leadingIcon={SettingsIcon}
                onClick={onSettings}
              />
            )}
          </div>
          {!review && total > 0 && (
            <div className="project-progress">
              <ProgressCircle
                size="sm"
                aria-label="Tiến độ hoàn tất"
                value={done}
                maxValue={total}
              />
              <span>
                {done}/{total} hoàn tất
              </span>
            </div>
          )}
        </div>
      </div>
      {hasProjects && (total > 0 || review) && (
        <Button
          className="add-task"
          aria-label="Thêm công việc"
          leadingIcon={AddIcon}
          onClick={onAdd}
        >
          <span className="hidden sm:inline">Thêm công việc</span>
          <span className="sm:hidden">Thêm</span>
        </Button>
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
