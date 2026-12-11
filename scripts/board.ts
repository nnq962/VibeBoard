// Runs the board in the background on macOS (launchd) and keeps it on the latest commit of `main`.
//   pnpm board install     build the latest commit, run it now and at every login
//   pnpm board uninstall   stop it and take it out again; data stays
//   pnpm board status      what runs, since when, and how the last update went
//   pnpm board update      build and switch to the latest commit now
//   pnpm board restart     restart what runs
//   pnpm board logs        the last lines of the log
//
// What runs is a copy of the commit under data/app/releases, never the working folder, so half-finished edits and
// builds there do not reach the board. A new copy has to start on a copy of the database before it takes over.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:net'
import { homedir } from 'node:os'
import { basename, delimiter, dirname, join, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

/** The repository, also when this script runs from a release of it. */
const home = process.env.VIBEBOARD_HOME ?? fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '')
const branch = process.env.VIBEBOARD_BRANCH ?? 'main'
const label = process.env.VIBEBOARD_LABEL ?? 'local.vibeboard'
const port = Number(process.env.VIBEBOARD_PORT ?? 4317)
const database = process.env.VIBEBOARD_DB ?? join(home, 'data/vibeboard.sqlite')

const app = join(home, 'data/app')
const releases = join(app, 'releases')
const current = join(app, 'current')
const stateFile = join(app, 'update.json')
const lockFile = join(app, 'update.lock')
const requestFile = join(app, 'update-requested')
const autoOffFile = join(app, 'auto-update-off')
const boardLog = join(app, 'board.log')
const updateLog = join(app, 'update.log')
const agents = join(homedir(), 'Library/LaunchAgents')
const domain = 'gui/' + process.getuid!()
const jobs = { board: label + '.board', updater: label + '.updater' }
/** Node warns on every start that its SQLite is experimental. */
const quiet = '--disable-warning=ExperimentalWarning'
const plistOf = (job: string) => join(agents, job + '.plist')
const url = 'http://127.0.0.1:' + port

const git = (...args: string[]) => execFileSync('git', ['-C', home, ...args], { encoding: 'utf8' }).trim()
const launchctl = (...args: string[]) => spawnSync('launchctl', args, { encoding: 'utf8' })
const loaded = (job: string) => launchctl('print', domain + '/' + job).status === 0

function fail(message: string): never {
  console.error('✖ ' + message)
  process.exit(1)
}

/** One line in the update log, in the shape the System page reads. */
function log(message: string, level = 'info') {
  const line = `${new Date().toISOString()} ${level} ${message}`
  console.log(message)
  mkdirSync(app, { recursive: true })
  appendFileSync(updateLog, line + '\n')
}

function trimLog(file: string) {
  const size = statSync(file, { throwIfNoEntry: false })?.size ?? 0
  if (size <= 1024 * 1024) return
  const kept = readFileSync(file, 'utf8').slice(-200 * 1024)
  // Emptied in place: launchd keeps the file open, and appends to it.
  truncateSync(file, 0)
  appendFileSync(file, kept.slice(kept.indexOf('\n') + 1))
}

interface Release {
  commit: string
  version: string
  builtAt: string
}
interface UpdateState {
  state: 'building' | 'done' | 'failed'
  commit: string
  subject: string
  startedAt: string
  finishedAt: string | null
  error: string
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch {
    return null
  }
}
const release = (dir = current) => readJson<Release>(join(dir, 'release.json'))

function saveState(state: UpdateState) {
  writeFileSync(stateFile + '.tmp', JSON.stringify(state, null, 2))
  renameSync(stateFile + '.tmp', stateFile)
}

/** Folders to find node, pnpm and git in, without the ones pnpm adds for the script it runs. */
function cleanPath() {
  const path = (process.env.PATH ?? '').split(delimiter)
  return [...new Set([...path, '/usr/bin', '/bin', '/usr/sbin', '/sbin'])].filter(
    (dir) => dir && !dir.includes('node_modules') && !dir.includes('/private/tmp/'),
  )
}
/** Node as found in PATH rather than the version behind it, so an upgrade of Node does not break the service. */
const node = () => cleanPath().find((dir) => existsSync(join(dir, 'node')))! + '/node'

/** Runs a build step; its output goes to the log file only when it fails. */
function run(command: string, args: string[], cwd: string) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, PATH: cleanPath().join(delimiter), CI: '1' },
  })
  if (result.status === 0) return
  const output = (result.error?.message ?? '') + (result.stdout ?? '') + (result.stderr ?? '')
  throw new Error(
    `${basename(command)} ${args.join(' ')} thất bại:\n${output.trim().split('\n').slice(-15).join('\n')}`,
  )
}

async function freePort() {
  const server = createServer()
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const { port: free } = server.address() as { port: number }
  await new Promise((done) => server.close(done))
  return free
}

async function health(at = url) {
  try {
    const response = await fetch(at + '/api/health', { signal: AbortSignal.timeout(2000) })
    return (await response.json()) as { version: string; commit?: string | null; service?: boolean }
  } catch {
    return null
  }
}

function copyDatabase(to: string) {
  if (!existsSync(database)) return
  const db = new DatabaseSync(database, { readOnly: true })
  try {
    db.prepare('VACUUM INTO ?').run(to)
  } finally {
    db.close()
  }
}

const schemaOf = (file: string) => {
  if (!existsSync(file)) return 0
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    return Number(db.prepare('PRAGMA user_version').get()!.user_version)
  } finally {
    db.close()
  }
}

/** Starts a release on a copy of the database and a spare port, to find out whether it would run for real. */
async function tryOut(dir: string) {
  const copy = join(app, 'trial.sqlite')
  const clear = () => ['', '-wal', '-shm'].forEach((end) => rmSync(copy + end, { force: true }))
  clear()
  copyDatabase(copy)
  const trialPort = await freePort()
  const { VIBEBOARD_SERVICE: _service, ...env } = process.env
  const child = spawn(node(), [quiet, join(dir, 'apps/api/src/server.ts')], {
    cwd: dir,
    env: { ...env, VIBEBOARD_PORT: String(trialPort), VIBEBOARD_DB: copy },
  })
  let output = ''
  child.stdout.on('data', (data) => (output += data))
  child.stderr.on('data', (data) => (output += data))
  try {
    for (let i = 0; i < 60 && child.exitCode === null; i++) {
      if (await health('http://127.0.0.1:' + trialPort)) return
      await setTimeout(500)
    }
    throw new Error('Bản mới không khởi động được:\n' + output.trim().split('\n').slice(-15).join('\n'))
  } finally {
    child.kill('SIGKILL')
    await setTimeout(100)
    clear()
  }
}

/** Keeps a copy of the database from before a release that changes its structure. */
function backUpBefore(dir: string, version: string) {
  const migrations = readdirSync(join(dir, 'apps/api/migrations')).filter((name) => /^\d{3}-.*\.sql$/.test(name))
  if (!existsSync(database) || schemaOf(database) >= migrations.length) return
  const folder = join(dirname(database), 'backups')
  mkdirSync(folder, { recursive: true })
  const name = `auto-before-${version}-${new Date().toISOString().slice(0, 19).replaceAll(':', '')}.sqlite`
  copyDatabase(join(folder, name))
  log('Đã sao lưu dữ liệu: ' + name)
  const old = readdirSync(folder)
    .filter((file) => file.startsWith('auto-before-'))
    .map((file) => ({ file, time: statSync(join(folder, file)).mtimeMs }))
    .toSorted((a, b) => b.time - a.time)
    .slice(5)
  for (const { file } of old) rmSync(join(folder, file))
}

function point(dir: string) {
  rmSync(current + '.tmp', { force: true })
  symlinkSync(dir, current + '.tmp')
  renameSync(current + '.tmp', current)
}

/** Only one update at a time; a lock left by one that died does not count. */
function lock() {
  try {
    const file = openSync(lockFile, 'wx')
    writeFileSync(file, String(process.pid))
    closeSync(file)
    return true
  } catch {
    const pid = Number(readFileSync(lockFile, 'utf8'))
    try {
      process.kill(pid, 0)
      return false
    } catch {
      rmSync(lockFile, { force: true })
      return lock()
    }
  }
}

/** Builds the latest commit and switches to it. False when there was nothing to do. */
async function update(auto: boolean): Promise<boolean> {
  mkdirSync(releases, { recursive: true })
  const asked = existsSync(requestFile)
  if (auto && !asked && existsSync(autoOffFile)) return false
  if (!lock()) {
    if (auto) return false
    fail('Đang có một lần cập nhật khác chạy.')
  }
  rmSync(requestFile, { force: true })
  const startedAt = new Date().toISOString()
  let commit = ''
  let subject = ''
  try {
    commit = git('rev-parse', 'refs/heads/' + branch)
    const before = readJson<UpdateState>(stateFile)
    if (release()?.commit === commit) {
      // One that was cut short after the switch.
      if (before?.state === 'building')
        saveState({ ...before, state: 'done', commit, finishedAt: new Date().toISOString() })
      return false
    }
    // Not again and again: a commit that failed waits for the next one, or for someone to ask.
    if (auto && !asked && before?.state === 'failed' && before.commit === commit) return false

    trimLog(updateLog)
    subject = git('log', '-1', '--format=%s', commit)
    saveState({ state: 'building', commit, subject, startedAt, finishedAt: null, error: '' })
    log(`Đang cập nhật lên ${commit.slice(0, 7)}: ${subject}`)

    const dir = join(releases, commit)
    if (!release(dir)) {
      rmSync(dir, { recursive: true, force: true })
      mkdirSync(dir, { recursive: true })
      const archive = join(app, 'source.tar')
      git('archive', '--format=tar', '-o', archive, commit)
      run('tar', ['-xf', archive, '-C', dir], home)
      rmSync(archive)
      run('pnpm', ['install', '--frozen-lockfile', '--prefer-offline'], dir)
      run('pnpm', ['build'], dir)
      await tryOut(dir)
      const { version } = readJson<{ version: string }>(join(dir, 'package.json'))!
      writeFileSync(join(dir, 'release.json'), JSON.stringify({ commit, version, builtAt: new Date().toISOString() }))
    }
    const built = release(dir)!
    const previous = existsSync(current) ? readlinkSync(current) : null
    const schema = schemaOf(database)
    backUpBefore(dir, built.version)
    point(dir)
    if (loaded(jobs.board)) {
      launchctl('kickstart', '-k', domain + '/' + jobs.board)
      await switched(commit, previous, schema)
    }
    for (const name of readdirSync(releases))
      if (join(releases, name) !== dir && join(releases, name) !== previous)
        rmSync(join(releases, name), { recursive: true, force: true })
    saveState({ state: 'done', commit, subject, startedAt, finishedAt: new Date().toISOString(), error: '' })
    log(`Đã cập nhật lên v${built.version} (${commit.slice(0, 7)}).`)
    return true
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    saveState({ state: 'failed', commit, subject, startedAt, finishedAt: new Date().toISOString(), error: message })
    log('Cập nhật thất bại, vẫn chạy bản cũ. ' + message.replaceAll('\n', '\n  '), 'error')
    process.exitCode = 1
    return false
  } finally {
    rmSync(lockFile, { force: true })
  }
}

/** Waits for the service to answer with the new commit, and goes back to the previous release when it does not. */
async function switched(commit: string, previous: string | null, schema: number) {
  for (let i = 0; i < 60; i++) {
    const state = await health()
    if (state?.commit === commit) return
    if (state && !state.service) {
      log(`Cổng ${port} đang do một bảng chạy tay giữ; tắt nó thì bản mới lên thay.`, 'warn')
      return
    }
    await setTimeout(500)
  }
  // An older release refuses a database the new one has already changed, so going back would not help.
  if (previous && schemaOf(database) === schema) {
    point(previous)
    launchctl('kickstart', '-k', domain + '/' + jobs.board)
  }
  throw new Error('Bản mới không trả lời sau 30 giây. Xem nhật ký bảng.')
}

const xml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function plist(value: unknown): string {
  if (Array.isArray(value)) return `<array>${value.map(plist).join('')}</array>`
  if (typeof value === 'boolean') return value ? '<true/>' : '<false/>'
  if (typeof value === 'number') return `<integer>${value}</integer>`
  if (value && typeof value === 'object')
    return `<dict>${Object.entries(value)
      .map(([key, item]) => `<key>${xml(key)}</key>${plist(item)}`)
      .join('\n')}</dict>`
  return `<string>${xml(String(value))}</string>`
}
function writeJob(job: string, config: Record<string, unknown>) {
  mkdirSync(agents, { recursive: true })
  writeFileSync(
    plistOf(job),
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
      `<plist version="1.0">${plist({ Label: job, ...config })}</plist>\n`,
  )
}
async function bootstrap(job: string) {
  launchctl('bootout', domain + '/' + job)
  for (let i = 0; i < 40 && loaded(job); i++) await setTimeout(250)
  const result = launchctl('bootstrap', domain, plistOf(job))
  if (result.status !== 0) fail(`launchd không nhận ${job}: ${result.stderr.trim()}`)
}

async function install() {
  if (process.platform !== 'darwin') fail('Chỉ cài được trên macOS. Nơi khác, chạy pnpm build rồi pnpm start.')
  if (home.includes(sep + 'data' + sep + 'app' + sep))
    fail('Chạy lệnh này trong thư mục repo, không phải trong data/app.')
  const before = await health()
  await update(false)
  if (!release()) fail('Chưa build được bản nào nên chưa cài. Xem lỗi ở trên.')

  const PATH = cleanPath().join(delimiter)
  const env = {
    PATH,
    VIBEBOARD_HOME: home,
    VIBEBOARD_BRANCH: branch,
    VIBEBOARD_LABEL: label,
    VIBEBOARD_PORT: String(port),
    VIBEBOARD_DB: database,
  }
  writeJob(jobs.board, {
    ProgramArguments: [node(), quiet, join(current, 'apps/api/src/server.ts')],
    WorkingDirectory: home,
    EnvironmentVariables: { ...env, VIBEBOARD_SERVICE: '1' },
    RunAtLoad: true,
    KeepAlive: true,
    StandardOutPath: boardLog,
    StandardErrorPath: boardLog,
  })
  writeJob(jobs.updater, {
    ProgramArguments: [node(), quiet, join(current, 'scripts/board.ts'), 'update', '--auto'],
    WorkingDirectory: home,
    EnvironmentVariables: env,
    RunAtLoad: true,
    // Git appends to this file with each commit, merge or pull on the branch; the interval is a fallback.
    WatchPaths: [git('rev-parse', '--path-format=absolute', '--git-path', 'logs/refs/heads/' + branch)],
    StartInterval: 600,
    StandardOutPath: '/dev/null',
    StandardErrorPath: join(app, 'updater-error.log'),
  })
  trimLog(boardLog)
  await bootstrap(jobs.board)
  await bootstrap(jobs.updater)
  if (before && !before.service) {
    console.log(
      `Đã cài. Cổng ${port} đang do một bảng chạy tay (v${before.version}) giữ: tắt nó đi là bảng nền tự lên thay.`,
    )
    return
  }
  for (let i = 0; i < 40; i++) {
    const state = await health()
    if (state?.service) {
      console.log(`Đã cài. VibeBoard v${state.version} đang chạy ở ${url} và sẽ tự chạy mỗi khi bạn đăng nhập.`)
      return
    }
    await setTimeout(500)
  }
  fail('Đã cài nhưng bảng chưa trả lời. Xem lỗi bằng pnpm board logs.')
}

async function uninstall() {
  for (const job of Object.values(jobs)) {
    launchctl('bootout', domain + '/' + job)
    rmSync(plistOf(job), { force: true })
  }
  console.log('Đã gỡ. Dữ liệu vẫn giữ nguyên; chạy tay bằng pnpm build rồi pnpm start.')
}

async function status() {
  const installed = loaded(jobs.board)
  const state = await health()
  const last = readJson<UpdateState>(stateFile)
  const lines = [
    ['Chạy ngầm', installed ? 'đã cài' : 'chưa cài (pnpm board install)'],
    [
      'Bảng',
      state
        ? `v${state.version} ở ${url}` + (state.service ? '' : ', chạy tay')
        : installed
          ? 'không trả lời (pnpm board logs)'
          : 'không chạy',
    ],
    ['Tự cập nhật', existsSync(autoOffFile) ? 'tắt' : 'bật'],
    [
      'Lần cập nhật cuối',
      last
        ? `${{ building: 'đang chạy', done: 'xong', failed: 'thất bại' }[last.state]} · ${last.commit.slice(0, 7)} ${last.subject}`
        : 'chưa có',
    ],
  ]
  for (const [name, value] of lines) console.log(name!.padEnd(18) + value)
  if (last?.state === 'failed') console.log('\n' + last.error)
}

function logs() {
  for (const file of [boardLog, updateLog]) {
    if (!existsSync(file)) continue
    console.log('── ' + file)
    console.log(readFileSync(file, 'utf8').trimEnd().split('\n').slice(-40).join('\n') + '\n')
  }
}

function restart() {
  if (!loaded(jobs.board)) fail('Bảng chưa được cài chạy ngầm. Chạy pnpm board install.')
  launchctl('kickstart', '-k', domain + '/' + jobs.board)
  console.log('Đang khởi động lại.')
}

const [command, flag] = process.argv.slice(2)
if (command === 'install') await install()
else if (command === 'uninstall') await uninstall()
else if (command === 'status') await status()
else if (command === 'logs') logs()
else if (command === 'restart') restart()
else if (command === 'update') {
  const changed = await update(flag === '--auto')
  if (!changed && !flag && !process.exitCode) console.log('Đang ở bản mới nhất.')
} else fail('dùng: pnpm board install | uninstall | status | update | restart | logs')
