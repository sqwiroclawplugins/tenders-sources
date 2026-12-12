// tenders-sources (the SqwiroClaw plugin standard, docs/plugins.md): the tenders desk's two read tools. An MCP server over stdio: one
// JSON-RPC 2.0 message per line on stdin, one per line on stdout. It reads the owner-opened countries' sources and the recorded
// opportunities through SqwiroClaw's plugin store API (`store.read`, scope office:read), over the same stdio, during a tool call.
// It imports nothing but Node's own modules, so its bundle (dist/index.mjs) is the whole of what runs. It has no network, no folder and
// no secret: the sources' pages are read by the agent's browser tool, never by this plugin.
import { createInterface } from 'node:readline'

const NAME = 'tenders-sources'
const VERSION = '0.1.0'
const STORE_TIMEOUT_MS = 20_000
const LIST_MAX = 50
const STAGES = ['found', 'judged', 'preparing', 'submitted', 'won', 'lost']
const TOOLS = [
  {
    name: 'sources',
    description: 'The tender sources of the countries the owner opened (read their pages with the browser tool).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list',
    description: 'The tender opportunities recorded, newest first (at most 50), one line each.',
    inputSchema: {
      type: 'object',
      properties: { stage: { type: 'string', description: 'Optional: only this stage: found, judged, preparing, submitted, won or lost' } },
      additionalProperties: false,
    },
  },
]

// ---------- the store API: SqwiroClaw answers this plugin's own requests on stdin ----------

const waiting = new Map()
let nextId = 0
const send = (m) => process.stdout.write(`${JSON.stringify(m)}\n`)

/** Ask the engine to read one part of the office (scope office:read). Rejects with the engine's message on a refusal. */
function storeRead(params) {
  return new Promise((resolve, reject) => {
    const id = `store-${++nextId}`
    const timer = setTimeout(() => {
      waiting.delete(id)
      reject(new Error('SqwiroClaw did not answer the store request in time'))
    }, STORE_TIMEOUT_MS)
    timer.unref?.()
    waiting.set(id, { resolve, reject, timer })
    send({ jsonrpc: '2.0', id, method: 'store.read', params })
  })
}

// The office:read shapes, settled with the Aiapps Developer in AIA-217: these two functions are the only place that knows them.
/** Open countries with their sources: [{ code, name, open, sources: [{ id, name, url }], reservedBids }] (a closed country answers sources: []). */
async function readCountries() {
  const r = await storeRead({ what: 'office', part: 'sources' })
  return Array.isArray(r?.countries) ? r.countries : []
}

/** Opportunities, newest first, at most 100, grants never among them (SqwiroClaw leaves them out): [{ id, stage, title, buyer, deadline, createdAt, ... }]. */
async function readOpportunities(stage) {
  const r = await storeRead({ what: 'office', part: 'opportunities', ...(stage ? { stage } : {}) })
  return Array.isArray(r) ? r.filter((o) => o) : []
}

// ---------- the tools: each takes its arguments and returns text; throw to report a failure ----------

const str = (v, max) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '').slice(0, max)

const handlers = {
  sources: async () => {
    const lines = (await readCountries())
      .filter((c) => c.open)
      .flatMap((c) => (Array.isArray(c.sources) ? c.sources : []).map((s) => `${c.code} ${c.name}: ${s.name} (${s.id}) ${s.url}`))
    return lines.join('\n') || 'No country is open for tenders.'
  },
  list: async (args) => {
    const stage = str(args.stage, 20)
    if (stage && !STAGES.includes(stage)) return '(none)' // an unknown stage lists nothing, as it always did
    const list = (await readOpportunities(stage))
      .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
      .slice(0, LIST_MAX)
    return list.map((o) => `${o.id} · ${o.stage} · ${o.title} · ${o.buyer} · ${o.deadline}`).join('\n') || '(none)'
  },
}

async function answer(msg) {
  switch (msg.method) {
    case 'initialize':
      return { protocolVersion: msg.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: NAME, version: VERSION } }
    case 'ping':
      return {}
    case 'tools/list':
      return { tools: TOOLS }
    case 'tools/call': {
      const fn = handlers[msg.params?.name]
      if (!fn) return { content: [{ type: 'text', text: `No tool ${msg.params?.name}` }], isError: true }
      try {
        return { content: [{ type: 'text', text: String(await fn(msg.params?.arguments ?? {})) }] }
      } catch (e) {
        return { content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }], isError: true }
      }
    }
    default:
      throw Object.assign(new Error(`Method not found: ${msg.method}`), { code: -32601 })
  }
}

createInterface({ input: process.stdin }).on('line', (line) => {
  let msg
  try {
    msg = JSON.parse(line)
  } catch {
    return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
  }
  // An answer to one of this plugin's own store requests.
  if (msg.method === undefined && msg.id !== undefined && waiting.has(msg.id)) {
    const w = waiting.get(msg.id)
    waiting.delete(msg.id)
    clearTimeout(w.timer)
    return msg.error ? w.reject(new Error(msg.error.message ?? 'the store request failed')) : w.resolve(msg.result)
  }
  if (msg.id === undefined) return // a notification (notifications/initialized): nothing to answer
  answer(msg).then(
    (result) => send({ jsonrpc: '2.0', id: msg.id, result }),
    (e) => send({ jsonrpc: '2.0', id: msg.id, error: { code: e.code ?? -32603, message: e.message } }),
  )
})
