/** A passage of a page by its words, so it is found again after the page is drawn anew. */
export interface TextQuote {
  quote: string
  /** What comes right before it, to tell it from the same words elsewhere. */
  before: string
}

interface Letter {
  node: Text
  offset: number
  char: string
}

/** The letters shown in `root` without spaces, which differ between a selection and the page; buttons do not count. */
function lettersOf(root: Node) {
  const letters: Letter[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    if (node.parentElement?.closest('button')) continue
    for (let offset = 0; offset < node.data.length; offset++) {
      const char = node.data[offset]!
      if (char.trim()) letters.push({ node, offset, char })
    }
  }
  return letters
}

const blockOf = (node: Node) => node.parentElement?.closest('p, li, h1, h2, h3, h4, td, th, pre, blockquote, div')

/** The passage a range covers within `root`, or null when it covers no text there. */
export function quoteOf(range: Range, root: Node): TextQuote | null {
  const letters = lettersOf(root)
  const inside = ({ node, offset }: Letter) =>
    range.comparePoint(node, offset) === 0 && range.comparePoint(node, offset + 1) === 0
  const start = letters.findIndex(inside)
  if (start < 0) return null
  let end = start
  while (end < letters.length && inside(letters[end]!)) end++
  let quote = ''
  for (let i = start; i < end; i++) {
    const letter = letters[i]!
    const last = letters[i - 1]
    if (i > start && last) {
      const gap =
        last.node === letter.node ? letter.offset > last.offset + 1 : blockOf(last.node) !== blockOf(letter.node)
      const spaced = last.node !== letter.node && (/\s$/.test(last.node.data) || /^\s/.test(letter.node.data))
      if (gap || spaced) quote += ' '
    }
    quote += letter.char
  }
  const before = letters
    .slice(Math.max(0, start - 32), start)
    .map((letter) => letter.char)
    .join('')
  return { quote, before }
}

/** Where a passage is in `root` now, or null when its words are gone. */
export function findQuote({ quote, before }: TextQuote, root: Node): Range | null {
  const wanted = quote.replace(/\s+/g, '')
  if (!wanted) return null
  const letters = lettersOf(root)
  const text = letters.map((letter) => letter.char).join('')
  let best = -1
  let bestScore = -1
  for (let at = text.indexOf(wanted); at >= 0; at = text.indexOf(wanted, at + 1)) {
    let score = 0
    while (score < before.length && at - score > 0 && text[at - 1 - score] === before[before.length - 1 - score])
      score++
    if (score > bestScore) {
      best = at
      bestScore = score
    }
  }
  if (best < 0) return null
  const first = letters[best]!
  const last = letters[best + wanted.length - 1]!
  const range = document.createRange()
  range.setStart(first.node, first.offset)
  range.setEnd(last.node, last.offset + 1)
  return range
}
