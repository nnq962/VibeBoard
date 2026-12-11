import { createServer } from 'node:net'
import { resolve } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { buildApp } from './app.ts'

const port = Number(process.env.VIBEBOARD_PORT ?? 4317)
const host = '127.0.0.1'
const database = process.env.VIBEBOARD_DB ? resolve(process.env.VIBEBOARD_DB) : undefined
const service = process.env.VIBEBOARD_SERVICE === '1'

function taken() {
  return new Promise<boolean>((done) => {
    const probe = createServer()
      .once('error', () => done(true))
      .once('listening', () => probe.close(() => done(false)))
      .listen(port, host)
  })
}

// Before the database is opened: a second board would bring its structure up to date under the one that is running.
if (await taken()) {
  const message = `Cổng ${port} đang được dùng, có thể bởi một VibeBoard khác.`
  if (!service) {
    console.error(message + ' Để chạy thêm một bảng, đặt VIBEBOARD_PORT và VIBEBOARD_DB khác.')
    process.exit(1)
  }
  console.log(`${new Date().toISOString()} warn ${message} Đang chờ.`)
  while (await taken()) await setTimeout(2000)
}

const app = buildApp({
  database,
  seedDemo: process.env.VIBEBOARD_DEMO !== '0',
  system: { service, home: process.env.VIBEBOARD_HOME, label: process.env.VIBEBOARD_LABEL, echo: true },
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close()
  })
}

try {
  await app.listen({ port, host })
} catch (error) {
  console.error(error)
  await app.close()
  process.exitCode = 1
}
