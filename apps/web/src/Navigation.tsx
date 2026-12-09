import { useEffect, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Drawer } from '@astryxdesign/core/Drawer'
import { HStack, VStack } from '@astryxdesign/core/Layout'
import { Heading, Text } from '@astryxdesign/core/Text'
import {
  Check,
  ChevronRight,
  Copy,
  Database,
  FolderPlus,
  Layers3,
  ListChecks,
  PanelsTopLeft,
  ScanEye,
  Terminal,
  X,
} from 'lucide-react'
import { ProgressSummary } from './presentation'
import type { Project } from '@vibeboard/contracts'

interface NavProps {
  projects: Project[]
  scope: string
  reviewCount: number
  online: boolean
  onSelect: (scope: string) => void
  onCreate: () => void
}

function NavContent({
  projects,
  scope,
  reviewCount,
  online,
  onSelect,
  onCreate,
  onClose,
}: NavProps & { onClose?: () => void }) {
  return (
    <VStack className="navigation-contents">
      <HStack className="brand" gap={3} vAlign="center">
        <img alt="" className="brand-mark" src="/favicon.svg" width="34" height="34" />
        <Text className="brand-type">VibeBoard</Text>
        {onClose && (
          <Button
            label="Đóng điều hướng"
            variant="ghost"
            size="sm"
            isIconOnly
            icon={<X size={16} />}
            onClick={onClose}
            className="push-end"
          />
        )}
      </HStack>
      <nav aria-label="Không gian làm việc">
        <Text className="nav-heading">Không gian làm việc</Text>
        <VStack gap={1}>
          <Button
            className={'nav-link ' + (scope === 'all' ? 'selected' : '')}
            aria-current={scope === 'all' ? 'page' : undefined}
            label="Tất cả công việc"
            icon={<PanelsTopLeft size={17} />}
            variant="ghost"
            onClick={() => onSelect('all')}
          />
          <Button
            className={'nav-link ' + (scope === 'review' ? 'selected' : '')}
            aria-current={scope === 'review' ? 'page' : undefined}
            label="Chờ tôi duyệt"
            variant="ghost"
            onClick={() => onSelect('review')}
          >
            <HStack gap={3} vAlign="center" width="100%">
              <ScanEye size={17} />
              <Text color="inherit">Chờ tôi duyệt</Text>
              <Text className="review-count">{reviewCount}</Text>
            </HStack>
          </Button>
        </VStack>
        <HStack className="projects-heading" vAlign="center" hAlign="between">
          <Text className="nav-heading">Dự án</Text>
          <Button
            label="Tạo dự án"
            isIconOnly
            icon={<FolderPlus size={16} />}
            size="sm"
            variant="ghost"
            onClick={onCreate}
          />
        </HStack>
        <VStack gap={1}>
          {projects.map((project) => (
            <Button
              key={project.id}
              label={project.name}
              className={'nav-link project-link ' + (scope === project.id ? 'selected' : '')}
              aria-current={scope === project.id ? 'page' : undefined}
              variant="ghost"
              onClick={() => onSelect(project.id)}
            >
              <HStack width="100%" gap={3} vAlign="center">
                <i className={'project-dot color-' + project.color} aria-hidden="true" />
                <Text color="inherit" className="project-link-name" maxLines={1}>
                  {project.name}
                </Text>
                {scope === project.id && <ChevronRight size={14} className="project-arrow" />}
              </HStack>
            </Button>
          ))}
          <Button
            label="Thêm dự án"
            icon={<FolderPlus size={16} />}
            className="nav-link new-project"
            variant="ghost"
            onClick={onCreate}
          />
        </VStack>
      </nav>
      <HStack className="sidebar-footer" gap={3} vAlign="center">
        <Text className="db-symbol">
          <Database size={17} />
        </Text>
        <VStack gap={0.5}>
          <Text weight="semibold">Workspace cục bộ</Text>
          <HStack gap={1.5} vAlign="center">
            <i className={'live-dot ' + (online ? 'is-live' : '')} aria-hidden="true" />
            <Text className="connection-label">{online ? 'SQLite đã kết nối' : 'Đang kết nối'}</Text>
          </HStack>
        </VStack>
      </HStack>
    </VStack>
  )
}

export function Navigation({
  mobileOpen,
  onClose,
  ...props
}: NavProps & { mobileOpen: boolean; onClose: () => void }) {
  return (
    <>
      <aside className="sidebar">
        <NavContent {...props} />
      </aside>
      {mobileOpen && (
        <Drawer isOpen label="Điều hướng" side="start" width={270} padding={0} onOpenChange={onClose}>
          <NavContent {...props} onClose={onClose} />
        </Drawer>
      )}
    </>
  )
}

export function AgentGuide({ project, onClose }: { project?: Project; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)
  const base = window.location.origin + '/api'
  const prompt = `Đọc hướng dẫn tại ${base}/guide. ${project ? 'Làm việc trong dự án ' + project.id + ' (' + project.name + ').' : 'Liệt kê dự án tại ' + base + '/projects để chọn đúng dự án.'} Đọc các công việc cần làm. Khi nhận một việc, chuyển sang in_progress. Làm xong, ghi kết quả và chuyển sang review để tôi tự kiểm tra.`
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
    } catch {
      setCopyError(true)
    }
  }
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <Dialog isOpen onOpenChange={onClose} width={540} padding={0} aria-label="Hướng dẫn Agent">
      <DialogHeader title="Hướng dẫn Agent" onOpenChange={onClose} hasDivider />
      <VStack gap={4} padding={5} className="agent-guide">
        <Text>
          Agent trên cùng máy có thể đọc dự án, thêm công việc và cập nhật trạng thái qua HTTP API của
          VibeBoard.
        </Text>
        <VStack gap={2}>
          <Heading level={3}>Gửi cho Agent</Heading>
          <blockquote>{prompt}</blockquote>
          <Button
            label={copied ? 'Đã sao chép' : 'Sao chép yêu cầu'}
            variant="primary"
            icon={copied ? <Check size={16} /> : <Copy size={16} />}
            onClick={copy}
          />
        </VStack>
        {copyError && <Text role="status">Hãy chọn và sao chép đoạn văn bản ở trên.</Text>}
        <Button
          href="/api/guide"
          target="_blank"
          rel="noreferrer"
          label="Xem tài liệu API"
          variant="ghost"
          icon={<Terminal size={16} />}
        />
      </VStack>
    </Dialog>
  )
}

export function Hero({
  project,
  review,
  done,
  total,
}: {
  project?: Project
  review: boolean
  done: number
  total: number
}) {
  const Icon = project ? Layers3 : review ? ScanEye : ListChecks
  return (
    <section className={'hero color-' + (project?.color ?? 'violet')}>
      <VStack className="hero-copy" gap={2}>
        <HStack gap={2} vAlign="center" className="hero-overline">
          <Icon size={15} />
          <Text color="inherit">{project ? 'Dự án / ' + project.id : 'Không gian cá nhân'}</Text>
          {project?.isDemo && <Text className="sample-label">Bảng mẫu</Text>}
        </HStack>
        <Heading level={1} className="hero-title">
          {project?.name ?? (review ? 'Chờ tôi duyệt' : 'Tất cả công việc')}
        </Heading>
        <Text className="hero-description" color="inherit" maxLines={2}>
          {project
            ? project.description || project.repoPath
            : review
              ? 'Các công việc đang đợi bạn kiểm tra trước khi hoàn tất.'
              : 'Theo dõi công việc của bạn và Agent trên tất cả dự án.'}
        </Text>
      </VStack>
      <i className="hero-grid" aria-hidden="true" />
      <aside className="hero-progress">
        {review ? (
          <VStack gap={1}>
            <Text color="inherit">Cần kiểm tra</Text>
            <strong>{total}</strong>
          </VStack>
        ) : (
          <ProgressSummary done={done} total={total} />
        )}
      </aside>
    </section>
  )
}
