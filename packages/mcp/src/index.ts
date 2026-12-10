#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { actor, defaultActor } from '@vibeboard/contracts'
import { createServer } from './server.ts'

const baseUrl = process.env.VIBEBOARD_URL ?? `http://127.0.0.1:${process.env.VIBEBOARD_PORT ?? 4317}`
const name = actor.safeParse(process.env.VIBEBOARD_ACTOR ?? defaultActor)
if (!name.success) {
  console.error('VIBEBOARD_ACTOR không hợp lệ: ' + name.error.issues[0]!.message)
  process.exit(1)
}

// stdout carries the MCP protocol, so diagnostics go to stderr.
await createServer({ baseUrl, actor: name.data }).connect(new StdioServerTransport())
console.error(`VibeBoard MCP · ${baseUrl} · ${name.data}`)
