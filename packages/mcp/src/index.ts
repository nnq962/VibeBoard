#!/usr/bin/env node
import { randomUUID } from 'node:crypto'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { actor, defaultActor } from '@vibeboard/contracts'
import { createClient } from './client.ts'
import { startPresence } from './presence.ts'
import { createServer } from './server.ts'

const baseUrl = process.env.VIBEBOARD_URL ?? `http://127.0.0.1:${process.env.VIBEBOARD_PORT ?? 4317}`
const name = actor.safeParse(process.env.VIBEBOARD_ACTOR ?? defaultActor)
if (!name.success) {
  console.error('VIBEBOARD_ACTOR không hợp lệ: ' + name.error.issues[0]!.message)
  process.exit(1)
}

const options = { baseUrl, actor: name.data, sessionId: randomUUID() }
const server = createServer(options)
const presence = startPresence(createClient(options), {
  sessionId: options.sessionId,
  cwd: process.cwd(),
  clientName: () => server.server.getClientVersion()?.name ?? '',
})
// The first beat waits for the handshake so it can name the Agent tool.
server.server.oninitialized = () => void presence.beat()

let closing = false
async function close() {
  if (closing) return
  closing = true
  await presence.stop()
  process.exit(0)
}
process.stdin.on('end', close)
process.on('SIGINT', close)
process.on('SIGTERM', close)

// stdout carries the MCP protocol, so diagnostics go to stderr.
await server.connect(new StdioServerTransport())
console.error(`VibeBoard MCP · ${baseUrl} · ${name.data}`)
