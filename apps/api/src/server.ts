import { resolve } from 'node:path'
import { buildApp } from './app.ts'

const port = Number(process.env.VIBEBOARD_PORT ?? 4317)
const database = process.env.VIBEBOARD_DB ? resolve(process.env.VIBEBOARD_DB) : undefined
const app = buildApp({ database, seedDemo: process.env.VIBEBOARD_DEMO !== '0' })

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close()
  })
}

try {
  console.log(`VibeBoard · ${await app.listen({ port, host: '127.0.0.1' })}`)
} catch (error) {
  console.error(error)
  await app.close()
  process.exitCode = 1
}
