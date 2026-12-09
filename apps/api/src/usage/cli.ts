import { execFile, spawn } from 'node:child_process'
import { constants } from 'node:fs'
import { access } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

type Tool = 'codex' | 'agy' | 'claude' | 'gemini'
const outputLimit = 512 * 1024
const timeout = 10_000

export async function executable(name: Tool) {
  const file = process.platform === 'win32' ? name + '.exe' : name
  const dirs = (process.env.PATH ?? '').split(delimiter).filter(isAbsolute)
  const paths = [...dirs, join(homedir(), '.local/bin')].map(dir => join(dir, file))
  if (name === 'agy') paths.push(fileURLToPath(new URL('../../../../data/tools/' + file, import.meta.url)))
  if (name === 'codex' && process.platform === 'darwin') {
    paths.push('/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex',
      '/Applications/Codex.app/Contents/Resources/codex')
  }
  for (const path of new Set(paths)) {
    try { await access(path, constants.X_OK); return path } catch { /* Try the next installation. */ }
  }
  return null
}

function commandOutput(path: string, args: string[], options: { authStatus?: boolean; help?: boolean } = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(path, args, {
      cwd: tmpdir(), timeout, killSignal: 'SIGKILL', maxBuffer: outputLimit, windowsHide: true,
      env: { ...process.env, CI: '1', NO_COLOR: '1' },
    }, (error, stdout, stderr) => {
      if (error && !(options.authStatus && error.code === 1)) return reject(new Error('Command unavailable'))
      resolve(options.help ? stdout + '\n' + stderr : stdout)
    })
    child.stdin?.end()
    child.stdin?.on('error', () => {})
  })
}

export async function readAgyLimits(path: string): Promise<unknown> {
  // Older launchers accept positional text as a prompt. Only use the advertised subcommand.
  if (!/^\s+usage\s+[^\n]+$/m.test(await commandOutput(path, ['--help'], { help: true }))) {
    throw new Error('Usage command unavailable')
  }
  return JSON.parse(await commandOutput(path, ['usage', '--json']))
}

export async function claudeSignedOut(path: string) {
  const result: unknown = JSON.parse(await commandOutput(path, ['auth', 'status', '--json'], { authStatus: true }))
  return typeof result === 'object' && result !== null && 'loggedIn' in result && result.loggedIn === false
}

// The app server authenticates the read with the current CLI account.
// Only the handshake and a quota read are needed. No thread is created.
export function readCodexLimits(path: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(path, ['app-server', '--listen', 'stdio://'], {
      cwd: tmpdir(), stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true,
    })
    let pending = ''
    let bytes = 0
    let finished = false
    const deadline = setTimeout(fail, timeout)
    function finish() {
      finished = true
      clearTimeout(deadline)
      child.stdin.end()
      if (child.exitCode === null && child.signalCode === null && child.pid) {
        const forceClose = setTimeout(() => child.kill('SIGKILL'), 500).unref()
        child.once('close', () => clearTimeout(forceClose))
        child.kill('SIGTERM')
      }
    }
    function fail() {
      if (finished) return
      finish()
      reject(new Error('Codex quota unavailable'))
    }
    function send(message: object) {
      child.stdin.write(JSON.stringify(message) + '\n')
    }
    child.once('error', fail)
    child.once('close', fail)
    child.stdin.on('error', fail)
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      if (finished) return
      bytes += Buffer.byteLength(chunk)
      if (bytes > outputLimit) return fail()
      const lines = (pending + chunk).split('\n')
      pending = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.trim()) continue
        try {
          const message = JSON.parse(line)
          if (message.method || (message.id !== 1 && message.id !== 2)) continue
          if (!message.result || message.error) return fail()
          if (message.id === 2) {
            finish()
            resolve(message.result)
            return
          }
          send({ method: 'initialized', params: {} })
          send({ id: 2, method: 'account/rateLimits/read', params: {} })
        } catch { return fail() }
      }
    })
    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'vibeboard', version: '1.0.0' }, capabilities: {} } })
  })
}
