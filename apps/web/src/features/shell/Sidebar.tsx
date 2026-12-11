import { type MouseEvent } from 'react'
import { SlidingNumber } from '@animate-ui/react/primitives/texts/sliding-number'
import type { Project } from '@vibeboard/contracts'
import { ProjectMark } from '@/components/app/presentation'
import { Button } from '@/components/ui/button'
import {
  Sidebar as SidebarRoot,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from '@/components/ui/sidebar'
import { AddIcon, CloseIcon, DocsIcon, GuideIcon, ListIcon, ReviewIcon, StorageIcon, SystemIcon } from '@/icons'
import { MotionIcon } from '@/components/app/MotionIcon'
import { version } from '../../../package.json'

interface NavProps {
  projects: Project[]
  scope: string
  reviewCount: number
  questionCount: number
  onSelect: (scope: string) => void
  onCreate: (from: HTMLElement | null) => void
  onGuide: (from: HTMLElement | null) => void
  onStorage: (from: HTMLElement | null) => void
  onSystem: (from: HTMLElement | null) => void
}

export function Sidebar({
  projects,
  scope,
  reviewCount,
  questionCount,
  onSelect,
  onCreate,
  onGuide,
  onStorage,
  onSystem,
}: NavProps) {
  const { isMobile, setOpenMobile } = useSidebar()
  function follow(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (isMobile) setOpenMobile(false)
    onSelect(id)
  }
  function launch(event: MouseEvent<HTMLButtonElement>, action: NavProps['onCreate']) {
    const trigger = isMobile
      ? document.querySelector<HTMLElement>('[data-slot="sidebar-trigger"]')
      : event.currentTarget
    if (isMobile) setOpenMobile(false)
    action(trigger)
  }
  const sections = [
    { id: 'all', label: 'Tất cả công việc', icon: ListIcon },
    { id: 'review', label: 'Chờ tôi duyệt', icon: ReviewIcon },
  ]
  return (
    <SidebarRoot collapsible="icon">
      <SidebarHeader className="flex-row items-center">
        <SidebarMenu className="min-w-0 flex-1">
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip={'VibeBoard v' + version}
              render={
                <a
                  href={location.pathname + '#all'}
                  aria-label="VibeBoard, tất cả công việc"
                  onClick={(e) => follow(e, 'all')}
                />
              }
            >
              <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <MotionIcon name="brand" mode="loop" className="size-5" />
              </div>
              <span className="grid text-left leading-tight">
                <span className="text-base font-semibold tracking-tight">VibeBoard</span>
                <span className="mt-0.5 font-mono text-xs text-muted-foreground" title="Phiên bản web">
                  v{version}
                </span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        {isMobile && (
          <Button size="icon-sm" variant="ghost" aria-label="Đóng điều hướng" onClick={() => setOpenMobile(false)}>
            <CloseIcon />
          </Button>
        )}
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Điều hướng công việc">
          <SidebarGroup>
            <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">
              Không gian làm việc
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {sections.map(({ id, label, icon: Icon }) => (
                  <SidebarMenuItem key={id}>
                    <SidebarMenuButton
                      isActive={scope === id}
                      tooltip={label}
                      render={
                        <a
                          href={location.pathname + '#' + id}
                          aria-current={scope === id ? 'page' : undefined}
                          aria-label={label}
                          onClick={(e) => follow(e, id)}
                        />
                      }
                    >
                      <Icon />
                      <span>{label}</span>
                    </SidebarMenuButton>
                    {id === 'review' && reviewCount + questionCount > 0 && (
                      <SidebarMenuBadge
                        className="text-muted-foreground"
                        aria-label={[
                          reviewCount && reviewCount + ' công việc chờ duyệt',
                          questionCount && questionCount + ' câu hỏi chờ trả lời',
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      >
                        <SlidingNumber number={reviewCount + questionCount} initiallyStable />
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          <SidebarGroup>
            <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">Dự án</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {projects.map((project) => (
                  <SidebarMenuItem key={project.id}>
                    <SidebarMenuButton
                      isActive={scope === project.id}
                      tooltip={project.name}
                      render={
                        <a
                          href={location.pathname + '#' + project.id}
                          aria-current={scope === project.id ? 'page' : undefined}
                          aria-label={project.name}
                          onClick={(e) => follow(e, project.id)}
                        />
                      }
                    >
                      <ProjectMark color={project.color} className="-ml-0.5" />
                      <span className="min-w-0 flex-1 truncate">{project.name}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip="Thêm dự án"
                    aria-label="Thêm dự án"
                    className="text-muted-foreground"
                    onClick={(e) => launch(e, onCreate)}
                  >
                    <AddIcon />
                    <span>Thêm dự án</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </nav>
      </SidebarContent>
      <SidebarSeparator className="data-horizontal:w-auto" />
      <SidebarFooter>
        <SidebarMenu>
          {/* Most used first. Those that take a quick look open over the work; the docs are long and get a page. */}
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Hệ thống" aria-label="Hệ thống" onClick={(e) => launch(e, onSystem)}>
              <SystemIcon />
              <span>Hệ thống</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Dung lượng" aria-label="Dung lượng" onClick={(e) => launch(e, onStorage)}>
              <StorageIcon />
              <span>Dung lượng</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Hướng dẫn Agent"
              aria-label="Hướng dẫn Agent"
              onClick={(e) => launch(e, onGuide)}
            >
              <GuideIcon />
              <span>Hướng dẫn Agent</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={scope === 'docs'}
              tooltip="Tài liệu API"
              render={
                <a
                  href={location.pathname + '#docs'}
                  aria-current={scope === 'docs' ? 'page' : undefined}
                  aria-label="Tài liệu API"
                  onClick={(e) => follow(e, 'docs')}
                />
              }
            >
              <DocsIcon />
              <span>Tài liệu API</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </SidebarRoot>
  )
}
