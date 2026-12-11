import { Button } from '@/components/ui/button'
import { MotionIcon } from '@/components/app/MotionIcon'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { AddIcon, FolderIcon, ListIcon, SearchIcon } from '@/icons'

export type EmptyKind = 'no-projects' | 'no-tasks' | 'review-clear' | 'no-matches'

/** What the workspace shows when there is nothing to list, with the action that gets the user going again. */
export function WorkspaceEmpty({
  kind,
  onCreateProject,
  onClearSearch,
  criteria,
}: {
  criteria?: string
  kind: EmptyKind
  onCreateProject: () => void
  onClearSearch: () => void
}) {
  if (kind === 'no-projects')
    return (
      <Empty className="empty-work">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderIcon />
          </EmptyMedia>
          <EmptyTitle>Chưa có dự án</EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={onCreateProject}>
            <AddIcon />
            Tạo dự án đầu tiên
          </Button>
        </EmptyContent>
      </Empty>
    )
  if (kind === 'no-matches')
    return (
      <Empty className="empty-work">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchIcon />
          </EmptyMedia>
          <EmptyTitle>Không tìm thấy công việc phù hợp</EmptyTitle>
          {criteria && <EmptyDescription className="wrap-anywhere">Đang lọc: {criteria}.</EmptyDescription>}
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={onClearSearch}>
            Xóa tìm kiếm và bộ lọc
          </Button>
        </EmptyContent>
      </Empty>
    )
  const review = kind === 'review-clear'
  return (
    <Empty className="empty-work">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          {review ? <MotionIcon name="celebrate" mode="loop" className="size-6" /> : <ListIcon />}
        </EmptyMedia>
        <EmptyTitle>{review ? 'Đã duyệt hết công việc' : 'Chưa có công việc'}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  )
}
