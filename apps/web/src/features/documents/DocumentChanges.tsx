import { useMemo } from 'react'
import { RichText } from '@/components/app/RichText'
import { documentChanges, type BlockChange } from '@/lib/diff'
import { cn } from '@/lib/utils'

const added = 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100'
const removed = 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-100'

function Change({ change }: { change: BlockChange }) {
  if (change.kind === 'changed')
    return (
      <p className="rounded-lg border border-dashed p-2.5 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">
        {change.words.map((part, index) => {
          const text = part.items.join('')
          if (part.kind === 'same') return <span key={index}>{text}</span>
          return part.kind === 'added' ? (
            <ins key={index} className={cn('rounded-sm no-underline', added)}>
              {text}
            </ins>
          ) : (
            <del key={index} className={cn('rounded-sm', removed)}>
              {text}
            </del>
          )
        })}
      </p>
    )
  if (change.kind === 'same') return <RichText text={change.block} document className="text-muted-foreground" />
  const Tag = change.kind === 'added' ? 'ins' : 'del'
  return (
    <Tag
      className={cn(
        // A straight bar inside the box: a border along the side would bend around its corners.
        'relative block rounded-xl py-2.5 pr-3.5 pl-5 no-underline before:absolute before:inset-y-3 before:left-2 before:w-[3px] before:rounded-full',
        change.kind === 'added'
          ? 'bg-emerald-50 before:bg-emerald-500 dark:bg-emerald-950/50'
          : 'bg-rose-50 before:bg-rose-500 dark:bg-rose-950/50',
      )}
    >
      <span className="sr-only">{change.kind === 'added' ? 'Thêm: ' : 'Bỏ: '}</span>
      <RichText text={change.block} document />
    </Tag>
  )
}

/** Blocks put in, or taken out, one after the other as one. */
function joined(changes: BlockChange[]) {
  const rows: BlockChange[] = []
  for (const change of changes) {
    const last = rows.at(-1)
    if (last && (change.kind === 'added' || change.kind === 'removed') && last.kind === change.kind)
      rows[rows.length - 1] = { ...change, block: last.block + '\n\n' + change.block }
    else rows.push(change)
  }
  return rows
}

/** A document with what an update put in and took out; long stretches left alone are folded. */
export function DocumentChanges({ before, after }: { before: string; after: string }) {
  const changes = useMemo(() => joined(documentChanges(before, after)), [before, after])
  if (changes.every((change) => change.kind === 'same'))
    return <p className="text-sm text-muted-foreground">Nội dung hai bản giống nhau.</p>
  const rows: (BlockChange | number)[] = []
  for (let i = 0; i < changes.length;) {
    let end = i
    while (end < changes.length && changes[end]!.kind === 'same') end++
    if (end - i > 2) {
      // Enough around a change to tell where it is.
      const first = i > 0 ? [changes[i]!] : []
      const last = end < changes.length ? [changes[end - 1]!] : []
      rows.push(...first, end - i - first.length - last.length, ...last)
      i = end
    } else rows.push(changes[i++]!)
  }
  return (
    <div className="grid min-w-0 gap-3 pb-4">
      {rows.map((row, index) =>
        typeof row === 'number' ? (
          <p
            key={index}
            className="flex items-center gap-3 text-xs text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border"
          >
            {row} đoạn không đổi
          </p>
        ) : (
          <Change key={index} change={row} />
        ),
      )}
    </div>
  )
}
