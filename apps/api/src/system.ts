import { execFile } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  openSync,
  closeSync,
  fstatSync,
  readFileSync,
  readSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import type { LogLine, LogSource, SystemReport, SystemUpdate } from '@vibeboard/contracts'
import packageJson from '../package.json' with { type: 'json' }

export interface SystemOptions {
  /** Run in the background by launchd (pnpm board install), which starts it again when it stops. */
  service?: boolean
  /** The repository this board is built from. */
  home?: string
  /** Prefix of the launchd jobs. */
  label?: string
  /** Also print the log, which launchd saves to a file. */
  echo?: boolean
  /** Starts a launchd job; replaced in tests. */
  launch?: (job: string) => Promise<unknown>
  /** Ends this process, for launchd to start it again; replaced in tests. */
  stop?: () => void
}

const run = promisify(execFile)
const sampleMs = 5000
const maxSamples = 180
const maxLines = 400

function readJson<T>(file: string | URL): T | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch {
    return null
  }
}

/** The last part of a log file that may be long. */
function tail(file: string, bytes = 96 * 1024) {
  if (!existsSync(file)) return ''
  const handle = openSync(file, 'r')
  try {
    const { size } = fstatSync(handle)
    const buffer = Buffer.alloc(Math.min(size, bytes))
    readSync(handle, buffer, 0, buffer.length, size - buffer.length)
    const text = buffer.toString('utf8')
    return size > bytes ? text.slice(text.indexOf('\n') + 1) : text
  } finally {
    closeSync(handle)
  }
}

/** Log entries; lines that do not start one, such as a stack trace, belong to the entry before them. */
function parseLog(text: string) {
  const lines: LogLine[] = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    const match = /^(\d{4}-\d{2}-\d{2}T[\d:.]+Z) (info|warn|error) (.*)$/.exec(line)
    const last = lines.at(-1)
    if (match) lines.push({ at: match[1]!, level: match[2] as LogLine['level'], message: match[3]! })
    // Node prints a crash on its own, without the time.
    else if (!last || (last.level !== 'error' && /^\S*(Error|node:|file:)/.test(line)))
      lines.push({ at: null, level: 'error', message: line })
    else last.message += '\n' + line
  }
  return lines.slice(-maxLines)
}

/** What the board knows about itself: how it runs, what it logged, and updates of its code. */
export function createSystem({
  service = false,
  home = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, ''),
  label = 'local.vibeboard',
  echo = false,
  launch = (job) => run('launchctl', ['kickstart', `gui/${process.getuid!()}/${label}.${job}`]),
  stop = () => process.kill(process.pid, 'SIGTERM'),
}: SystemOptions = {}) {
  const folder = join(home, 'data/app')
  const autoOff = join(folder, 'auto-update-off')
  const commit = readJson<{ commit: string }>(new URL('../../../release.json', import.meta.url))?.commit ?? null
  const startedAt = new Date().toISOString()
  const lines: LogLine[] = []
  const samples: SystemReport['samples'] = []
  const requests = { total: 0, errors: 0 }

  function log(message: string, level: LogLine['level'] = 'info') {
    const at = new Date().toISOString()
    lines.push({ at, level, message })
    if (lines.length > maxLines) lines.shift()
    if (echo) console.log(`${at} ${level} ${message}`)
  }

  let usedBefore = process.cpuUsage()
  let timeBefore = performance.now()
  function sample() {
    const used = process.cpuUsage()
    const time = performance.now()
    const busyMs = (used.user - usedBefore.user + used.system - usedBefore.system) / 1000
    const cpu = time > timeBefore ? (busyMs / (time - timeBefore)) * 100 : 0
    usedBefore = used
    timeBefore = time
    samples.push({ at: new Date().toISOString(), memory: process.memoryUsage.rss(), cpu: Math.round(cpu * 10) / 10 })
    if (samples.length > maxSamples) samples.shift()
  }
  const sampling = setInterval(sample, sampleMs)
  sampling.unref()

  // Asked of git at most every few seconds, however many pages are open.
  let latest: { at: number; value: Promise<SystemUpdate['latest']> } | undefined
  function latestCommit() {
    if (latest && Date.now() - latest.at < 5000) return latest.value
    const branch = process.env.VIBEBOARD_BRANCH ?? 'main'
    const git = async (...args: string[]) => (await run('git', ['-C', home, ...args])).stdout.trim()
    const value = Promise.all([
      git('log', '-1', '--format=%H%n%s', 'refs/heads/' + branch),
      git('show', `refs/heads/${branch}:package.json`),
    ]).then(
      ([head, manifest]) => {
        const [hash = '', subject = ''] = head.split('\n')
        return { commit: hash, subject, version: (JSON.parse(manifest) as { version: string }).version }
      },
      () => null,
    )
    latest = { at: Date.now(), value }
    return value
  }

  return {
    service,
    commit,
    log,
    requests,
    close: () => clearInterval(sampling),
    async report(): Promise<SystemReport> {
      if (!samples.length) sample()
      const newest = await latestCommit()
      return {
        version: packageJson.version,
        commit,
        service,
        startedAt,
        node: process.version,
        pid: process.pid,
        requests: { ...requests },
        samples: [...samples],
        update: {
          auto: !existsSync(autoOff),
          latest: newest,
          behind: newest !== null && (commit ? commit !== newest.commit : packageJson.version !== newest.version),
          last: service ? readJson<SystemUpdate['last']>(join(folder, 'update.json')) : null,
        },
      }
    },
    logs(source: LogSource): LogLine[] {
      if (source === 'update') return service ? parseLog(tail(join(folder, 'update.log'))) : []
      // The file goes back past the last start; without one there is only what this process remembers.
      return service ? parseLog(tail(join(folder, 'board.log'))) : [...lines]
    },
    restart() {
      log('Khởi động lại theo yêu cầu.')
      // After the answer has gone out.
      setTimeout(stop, 300).unref()
    },
    async update() {
      mkdirSync(folder, { recursive: true })
      writeFileSync(join(folder, 'update-requested'), '')
      await launch('updater')
    },
    setAuto(on: boolean) {
      mkdirSync(folder, { recursive: true })
      if (on) rmSync(autoOff, { force: true })
      else writeFileSync(autoOff, '')
    },
  }
}
