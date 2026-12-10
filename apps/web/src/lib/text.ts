import { projectLimits, searchable, stripDiacritics } from '@vibeboard/contracts'

export { searchable, stripDiacritics }

/** Project code from a name: initials of several words ("Website cá nhân" → WCN), or the first three letters of one. */
export function suggestProjectId(name: string) {
  const words =
    stripDiacritics(name)
      .toUpperCase()
      .match(/[A-Z0-9]+/g) ?? []
  const code = words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] ?? '')
  return code.replace(/^[^A-Z]+/, '').slice(0, words.length > 1 ? projectLimits.id : 3)
}

/** Anchor id for a heading: "Chọn dự án và nhận việc" → "chon-du-an-va-nhan-viec". */
export function slugify(text: string) {
  return searchable(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
