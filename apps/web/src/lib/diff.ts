/** A run of items that are in both lists, or only in the new or the old one. */
export interface DiffPart<T> {
  kind: 'same' | 'added' | 'removed'
  items: T[]
}

// Beyond this many comparisons the middle counts as rewritten rather than keeping the page waiting.
const maxCells = 4_000_000

/** What changed between two lists: the longest run of common items stays, what is left is removed or added. */
export function diff<T>(before: T[], after: T[]): DiffPart<T>[] {
  let start = 0
  while (start < before.length && start < after.length && before[start] === after[start]) start++
  let end = 0
  while (
    end < before.length - start &&
    end < after.length - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end++
  const a = before.slice(start, before.length - end)
  const b = after.slice(start, after.length - end)

  const parts: DiffPart<T>[] = []
  const push = (kind: DiffPart<T>['kind'], items: T[]) => {
    if (!items.length) return
    const last = parts.at(-1)
    if (last?.kind === kind) last.items.push(...items)
    else parts.push({ kind, items: [...items] })
  }
  push('same', before.slice(0, start))
  if (a.length * b.length > maxCells) {
    push('removed', a)
    push('added', b)
  } else {
    // common[i][j]: how many items of a from i and b from j on can be kept.
    const width = b.length + 1
    const common = new Uint32Array((a.length + 1) * width)
    for (let i = a.length - 1; i >= 0; i--)
      for (let j = b.length - 1; j >= 0; j--)
        common[i * width + j] =
          a[i] === b[j]
            ? common[(i + 1) * width + j + 1]! + 1
            : Math.max(common[(i + 1) * width + j]!, common[i * width + j + 1]!)
    let i = 0
    let j = 0
    let removed: T[] = []
    let added: T[] = []
    // What was taken out comes before what was put in its place.
    const flush = () => {
      push('removed', removed)
      push('added', added)
      removed = []
      added = []
    }
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        flush()
        push('same', [a[i]!])
        i++
        j++
      } else if (j >= b.length || (i < a.length && common[(i + 1) * width + j]! >= common[i * width + j + 1]!))
        removed.push(a[i++]!)
      else added.push(b[j++]!)
    }
    flush()
  }
  push('same', before.slice(before.length - end))
  return parts
}

/** Markdown cut at its blank lines, except inside code blocks. */
export function blocksOf(markdown: string) {
  const blocks: string[] = []
  let block: string[] = []
  let fenced = false
  const flush = () => {
    if (block.length) blocks.push(block.join('\n'))
    block = []
  }
  for (const line of markdown.replace(/\r\n/g, '\n').split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
    if (!line.trim() && !fenced) flush()
    else block.push(line)
  }
  flush()
  return blocks
}

/** A block of Markdown as it reads, without its marks. */
export function plainText(markdown: string) {
  return markdown
    .split('\n')
    .filter((line) => !/^\s*(```|~~~)/.test(line) && !/^\s*\|?[\s:|-]*-{3,}[\s:|-]*$/.test(line))
    .map((line) =>
      line
        .replace(/^\s*#{1,6}\s+/, '')
        .replace(/^\s*>\s?/, '')
        .replace(/^(\s*)[-*+]\s+/, '$1• ')
        .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '[ảnh]')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/(\*\*|__|`)/g, ''),
    )
    .join('\n')
}

/** One step of a changed document: a block left alone, taken out, put in, or reworded. */
export type BlockChange =
  { kind: 'same' | 'added' | 'removed'; block: string } | { kind: 'changed'; words: DiffPart<string>[] }

/** How a document changed, block by block, with rewordings word by word. */
export function documentChanges(before: string, after: string): BlockChange[] {
  const parts = diff(blocksOf(before), blocksOf(after))
  return parts.flatMap((part, index): BlockChange[] => {
    const { kind, items } = part
    const next = parts[index + 1]
    const previous = parts[index - 1]
    if (kind === 'removed' && next?.kind === 'added') {
      const rows: BlockChange[] = []
      for (let i = 0; i < Math.max(items.length, next.items.length); i++) {
        const old = items[i]
        const fresh = next.items[i]
        const words = old !== undefined && fresh !== undefined && rewording(old, fresh)
        if (words) rows.push({ kind: 'changed', words })
        else {
          if (old !== undefined) rows.push({ kind: 'removed', block: old })
          if (fresh !== undefined) rows.push({ kind: 'added', block: fresh })
        }
      }
      return rows
    }
    // Already shown with what it replaced.
    if (kind === 'added' && previous?.kind === 'removed') return []
    return items.map((block) => ({ kind, block }))
  })
}

/** Word by word, when enough of the block is left for that to read better than the two one after the other. */
function rewording(before: string, after: string) {
  // Each word with the space after it, so that a run of changed words is one change.
  const words = (text: string) => plainText(text).match(/\S+\s*/g) ?? []
  const [a, b] = [words(before), words(after)]
  const parts = diff(a, b)
  const size = (list: string[]) => list.reduce((total, word) => total + word.trim().length, 0)
  const kept = size(parts.flatMap((part) => (part.kind === 'same' ? part.items : [])))
  return kept * 2 >= (size(a) + size(b)) * 0.4 ? parts : undefined
}
