import type { ComponentType, ReactNode } from 'react'
import { Modal, ModalHeader, ModalBody, ModalFooter } from '@/components/base/modal/modal'
import { Drawer, DrawerHeader, DrawerBody, DrawerFooter } from '@/components/base/drawer/drawer'

interface OverlayProps {
  title: string
  label?: string
  description?: string
  drawer?: boolean
  icon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>
  onClose: () => void
  busy?: boolean
  children: ReactNode
  footer: ReactNode
}

export function OverlayLayout({
  title,
  label,
  description,
  drawer,
  icon,
  onClose,
  busy,
  children,
  footer,
}: OverlayProps) {
  const Surface = drawer ? Drawer : Modal
  const Header = drawer ? DrawerHeader : ModalHeader
  const Body = drawer ? DrawerBody : ModalBody
  const Footer = drawer ? DrawerFooter : ModalFooter
  return (
    <Surface
      isOpen
      size={drawer ? 'lg' : 'md'}
      aria-label={label ?? title}
      isDismissable={!busy}
      isKeyboardDismissDisabled={busy}
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <Header
        className="dialog-heading"
        title={title}
        description={description}
        icon={icon}
        closeLabel="Đóng"
        showCloseButton={!busy}
      />
      <Body className="dialog-content">{children}</Body>
      <Footer className="dialog-actions">{footer}</Footer>
    </Surface>
  )
}
