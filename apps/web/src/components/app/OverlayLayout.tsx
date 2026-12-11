import { createContext, useContext, useRef, type ReactNode } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'

const OverlayContext = createContext<{ open: boolean; returnTo: HTMLElement | null }>({ open: false, returnTo: null })

export function OverlayHost({
  open,
  returnTo,
  children,
}: {
  open: boolean
  returnTo: HTMLElement | null
  children: ReactNode
}) {
  return <OverlayContext.Provider value={{ open, returnTo }}>{children}</OverlayContext.Provider>
}

interface OverlayProps {
  title: string
  label?: string
  description?: string
  drawer?: boolean
  onClose: (reason: string) => void
  busy?: boolean
  children: ReactNode
  floatingLayerRef?: (element: HTMLDivElement | null) => void
  footer: ReactNode
}

export function OverlayLayout({
  title,
  label,
  description,
  drawer,
  onClose,
  busy,
  children,
  footer,
  floatingLayerRef,
}: OverlayProps) {
  const { open, returnTo } = useContext(OverlayContext)
  const content = useRef<HTMLDivElement>(null)
  const [Root, Content, Header, Title, Description, Footer] = drawer
    ? ([Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter] as const)
    : ([Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter] as const)

  const scrollArea = (
    <div
      data-overlay-scroll
      className={'min-h-0 overflow-y-auto overscroll-contain px-5 pb-5' + (drawer ? ' flex-1' : '')}
    >
      {children}
    </div>
  )

  return (
    <Root
      open={open}
      onOpenChange={(next, details) => {
        if (!next && busy) details.cancel()
        else if (!next) onClose(details.reason)
      }}
    >
      <Content
        ref={content}
        inert={!open}
        aria-hidden={!open || undefined}
        showCloseButton={!busy}
        aria-label={label}
        initialFocus={(kind) =>
          kind === 'touch'
            ? content.current
            : (content.current?.querySelector<HTMLElement>('[data-initial-focus]') ?? content.current)
        }
        finalFocus={() =>
          returnTo?.isConnected && returnTo.getClientRects().length
            ? returnTo
            : document.querySelector<HTMLElement>('[data-slot="sidebar-trigger"]')
        }
        className={
          drawer
            ? // Wider on wider screens, so reports with tables and code fit; capped where lines stay easy to read.
              'max-h-dvh gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl data-[side=right]:lg:max-w-2xl data-[side=right]:xl:max-w-3xl'
            : 'flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md'
        }
      >
        <Header className="max-h-[45dvh] shrink-0 gap-1.5 overflow-y-auto px-5 pt-5 pr-12 pb-4">
          <Title className="text-lg leading-snug font-semibold wrap-anywhere">{title}</Title>
          {description && <Description className="wrap-anywhere">{description}</Description>}
        </Header>
        {floatingLayerRef ? (
          <div className="relative grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]">
            {scrollArea}
            <div ref={floatingLayerRef} className="pointer-events-none absolute inset-0 z-20" />
          </div>
        ) : (
          scrollArea
        )}
        <Footer className="m-0 shrink-0 border-t bg-muted/40 px-5 py-3.5">{footer}</Footer>
      </Content>
    </Root>
  )
}
