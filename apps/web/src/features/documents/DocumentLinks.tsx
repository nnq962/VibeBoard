import type { DocumentInfo } from '@vibeboard/contracts'
import { Button } from '@/components/ui/button'
import { DocsIcon } from '@/icons'

export type OpenDocument = (document: DocumentInfo, trigger: HTMLElement | null) => void

/** The documents written for a task, each a button that opens it. */
export function DocumentLinks({ documents, onOpen }: { documents: DocumentInfo[]; onOpen: OpenDocument }) {
  if (!documents.length) return null
  return (
    <ul aria-label="Tài liệu" className="flex min-w-0 flex-wrap gap-2">
      {documents.map((document) => (
        <li key={document.id} className="min-w-0 max-w-full">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-haspopup="dialog"
            className="max-w-full"
            onClick={(event) => onOpen(document, event.currentTarget)}
          >
            <DocsIcon />
            <span className="truncate">{document.title}</span>
          </Button>
        </li>
      ))}
    </ul>
  )
}
