import { projectLimits } from '@vibeboard/contracts'

/** Drops Vietnamese diacritics so "Đăng nhập" can be matched or turned into an ASCII code. */
export function stripDiacritics(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (letter) => (letter === 'đ' ? 'd' : 'D'))
}

/** Lowercase, accent-free form used to compare search terms with task text. */
export function searchable(text: string) {
  return stripDiacritics(text).toLocaleLowerCase('vi')
}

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
