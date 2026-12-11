import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** An image at a fixed small size; clicking it shows it as large as the window allows. */
export function ImageThumb({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const name = alt.trim() || 'Ảnh'
  return (
    <Dialog>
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
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-max max-w-[calc(100vw-2rem)] flex-col gap-3 p-3 shadow-2xl sm:max-w-[calc(100vw-4rem)]">
        <div className="flex min-w-0 items-center gap-3 pr-9">
          <DialogTitle className="min-w-0 flex-1 truncate text-sm font-medium">{name}</DialogTitle>
          <a
            href={src}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: 'ghost', size: 'xs' }), 'shrink-0 text-muted-foreground')}
          >
            Mở tab mới
          </a>
        </div>
        <img src={src} alt={alt} className="min-h-0 min-w-0 rounded-lg object-contain" />
      </DialogContent>
    </Dialog>
  )
}
