// One version for the whole app, kept in every package.json and shown in the sidebar, /api/health and the MCP server.
//   node scripts/version.ts bump patch|minor|major   raise it everywhere and open a CHANGELOG entry
//   node scripts/version.ts check                    fail when the packages disagree, the CHANGELOG lacks the version,
//                                                    or app code changed since the last commit without a new version
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const manifests = [
  'package.json',
  'apps/web/package.json',
  'apps/api/package.json',
  'packages/mcp/package.json',
  'packages/contracts/package.json',
]
/** Paths whose changes reach users: code, migrations, the web's static files. Tests and docs do not count. */
const shipped = /^(apps\/(web|api)|packages\/(mcp|contracts))\/(src|migrations|public|index\.html)/
const changelog = 'CHANGELOG.md'
const levels = ['patch', 'minor', 'major'] as const

const read = (file: string) => readFileSync(root + file, 'utf8')
const versionOf = (file: string) => (JSON.parse(read(file)) as { version: string }).version
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()

function fail(message: string): never {
  console.error('✖ Phiên bản: ' + message)
  process.exit(1)
}

function bump(level: string) {
  if (!levels.includes(level as (typeof levels)[number])) fail(`chọn một mức: ${levels.join(', ')}.`)
  const [major, minor, patch] = versionOf('package.json').split('.').map(Number) as [number, number, number]
  const next =
    level === 'major'
      ? `${major + 1}.0.0`
      : level === 'minor'
        ? `${major}.${minor + 1}.0`
        : `${major}.${minor}.${patch + 1}`
  for (const file of manifests)
    writeFileSync(root + file, read(file).replace(/("version":\s*")[^"]+(")/, `$1${next}$2`))
  const day = new Date().toLocaleDateString('en-CA')
  const log = read(changelog)
  const at = log.indexOf('\n## ')
  const entry = `\n## ${next} · ${day}\n\n- \n`
  writeFileSync(root + changelog, at === -1 ? log.trimEnd() + '\n' + entry : log.slice(0, at) + entry + log.slice(at))
  console.log(`Phiên bản ${next}. Ghi thay đổi vào ${changelog} dưới mục ${next}.`)
}

function check() {
  const versions = Object.fromEntries(manifests.map((file) => [file, versionOf(file)]))
  const current = versions['package.json']!
  const off = manifests.filter((file) => versions[file] !== current)
  if (off.length) fail(`${off.join(', ')} khác ${current} của package.json gốc. Chạy pnpm bump để tăng đồng loạt.`)
  const entry = new RegExp(`^## ${current.replaceAll('.', '\\.')} · \\d{4}-\\d{2}-\\d{2}\\n+(- \\S.*)`, 'm')
  if (!entry.test(read(changelog)))
    fail(`${changelog} chưa có mục "## ${current} · YYYY-MM-DD" kèm ít nhất một dòng thay đổi.`)

  let changed: string[]
  let released: string
  try {
    // Edited files, staged or not, and new files git does not track yet.
    changed = [
      ...git('diff', '--name-only', 'HEAD').split('\n'),
      ...git('ls-files', '--others', '--exclude-standard').split('\n'),
    ].filter(Boolean)
    released = (JSON.parse(git('show', 'HEAD:package.json')) as { version: string }).version
  } catch {
    return // Outside a git checkout, or before the first commit: nothing to compare with.
  }
  const code = changed.filter((file) => shipped.test(file))
  if (code.length && released === current)
    fail(
      `mã ứng dụng đã đổi (${code.slice(0, 3).join(', ')}${code.length > 3 ? '…' : ''}) nhưng vẫn là ${current}. ` +
        'Chạy pnpm bump patch (sửa lỗi, chỉnh giao diện), minor (tính năng mới) hoặc major (đổi API hay dữ liệu không tương thích).',
    )
}

const [command, level = ''] = process.argv.slice(2)
if (command === 'bump') bump(level)
else if (command === 'check') check()
else fail('dùng "bump patch|minor|major" hoặc "check".')
