import { Dialog, DialogClose, DialogOverlay, DialogPortal, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { useState } from 'react'
import { Dialog as DialogPrimitive } from '@animate-ui/react/primitives/base-ui/dialog'
import { Button } from '@/components/ui/button'
import { CloseIcon } from '@/icons'
import { cn } from '@/lib/utils'

/** An image at a fixed small size; clicking it shows it as large as the window allows. */
export function ImageThumb({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const name = alt.trim() || 'Ảnh'
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        data-image-thumb
        className={cn(
          'inline-block h-24 w-36 max-w-full shrink-0 cursor-zoom-in overflow-hidden rounded-lg border bg-muted align-top transition-opacity outline-none hover:opacity-85 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
          className,
        )}
        aria-label={'Xem ảnh ' + name}
        title={name}
      >
        <img src={src} alt={alt} loading="lazy" className="size-full object-cover object-top" />
      </DialogTrigger>
      <DialogPortal>
        <DialogOverlay forceRender onClick={() => setOpen(false)} className="pointer-events-auto bg-black/50" />
        <DialogPrimitive.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-2 rounded-xl bg-popover p-3 shadow-2xl outline-none">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle className="min-w-0 truncate text-sm font-medium">{name}</DialogTitle>
            <DialogClose render={<Button variant="ghost" size="icon-sm" />} aria-label="Đóng">
              <CloseIcon />
            </DialogClose>
          </div>
          <img src={src} alt={alt} className="min-h-0 min-w-0 rounded-lg object-contain" />
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  )
}
