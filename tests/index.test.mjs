// tenders-sources' tests (node --test tests/): start the bundle as SqwiroClaw does, over stdio, and play the engine's part: answer its
// `store.read` requests from made-up data. Every name, buyer and address below is invented.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const dir = new URL('../', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('plugin.json', dir), 'utf8'))

const COUNTRIES = [
  { code: 'AA', name: 'Aland', open: true, sources: [{ id: 'aa-portal', name: 'Aland Procurement Portal', url: 'https://tenders.example.test' }] },
  { code: 'BB', name: 'Bland', open: false, sources: [] },
]
const opp = (n, extra = {}) => ({ id: `o${n}`, stage: 'found', title: `Tender ${n}`, buyer: 'Buyer', deadline: '2030-01-01T10:00:00Z', createdAt: `2030-01-${String(n).padStart(2, '0')}T00:00:00Z`, ...extra })

/** Start the bundle; `engine(params)` answers its store.read requests (params: what, part, stage?) with a result, or throws to refuse. */
function start(engine) {
  const p = spawn(process.execPath, [fileURLToPath(new URL(manifest.entry, dir))], { stdio: ['pipe', 'pipe', 'inherit'] })
  const waiting = new Map()
  const asked = []
  const write = (m) => p.stdin.write(`${JSON.stringify(m)}\n`)
  createInterface({ input: p.stdout }).on('line', (l) => {
    const m = JSON.parse(l)
    if (m.method === 'store.read') {
      asked.push(m.params)
      try {
        write({ jsonrpc: '2.0', id: m.id, result: engine(m.params) })
      } catch (e) {
        write({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: e.message } })
      }
      return
    }
    waiting.get(m.id)?.(m)
    waiting.delete(m.id)
  })
  let id = 0
  const call = (method, params) =>
    new Promise((resolve) => {
      const n = ++id
      waiting.set(n, resolve)
      write({ jsonrpc: '2.0', id: n, method, params })
    })
  const tool = async (name, args = {}) => (await call('tools/call', { name, arguments: args })).result
  return { call, tool, asked, stop: () => p.kill() }
}

const text = (r) => r.content[0].text

test('it lists exactly the tools plugin.json declares', async () => {
  const s = start(() => [])
  await s.call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
  const { result } = await s.call('tools/list')
  assert.deepEqual(result.tools.map((t) => t.name), manifest.tools.map((t) => t.name))
  assert.deepEqual(result.tools.map((t) => t.inputSchema), manifest.tools.map((t) => t.args))
  s.stop()
})

test('the manifest asks for no host, no folder and only the office read scope; both tools only read', () => {
  assert.deepEqual(manifest.permissions, { hosts: [], folders: [], store: ['office:read'] })
  assert.ok(manifest.tools.every((t) => t.readOnly === true && t.action === `plugin.${manifest.name}.${t.name}`))
})

test('sources: the open countries’ sources, one line each; a closed country is left out', async () => {
  const s = start((q) => (q.part === 'sources' ? { countries: COUNTRIES } : []))
  assert.equal(text(await s.tool('sources')), 'AA Aland: Aland Procurement Portal (aa-portal) https://tenders.example.test')
  assert.deepEqual(s.asked, [{ what: 'office', part: 'sources' }])
  s.stop()
})

test('sources: no open country says so', async () => {
  const s = start(() => ({ countries: COUNTRIES.map((c) => ({ ...c, open: false })) }))
  assert.equal(text(await s.tool('sources')), 'No country is open for tenders.')
  s.stop()
})

test('list: newest first, one line each; (none) when there are none', async () => {
  const s = start(() => [opp(1), opp(3), opp(2)])
  assert.deepEqual(text(await s.tool('list')).split('\n'), [
    'o3 · found · Tender 3 · Buyer · 2030-01-01T10:00:00Z',
    'o2 · found · Tender 2 · Buyer · 2030-01-01T10:00:00Z',
    'o1 · found · Tender 1 · Buyer · 2030-01-01T10:00:00Z',
  ])
  s.stop()
  const none = start(() => [])
  assert.equal(text(await none.tool('list')), '(none)')
  none.stop()
})

test('list: a stage keeps only that stage; an unknown stage lists nothing', async () => {
  const all = [opp(3, { stage: 'judged' }), opp(2, { stage: 'judged' }), opp(1)]
  const s = start((q) => all.filter((o) => !q.stage || o.stage === q.stage))
  assert.deepEqual(text(await s.tool('list', { stage: 'judged' })).split('\n').map((l) => l.split(' · ')[0]), ['o3', 'o2'])
  assert.deepEqual(s.asked.at(-1), { what: 'office', part: 'opportunities', stage: 'judged' })
  const before = s.asked.length
  assert.equal(text(await s.tool('list', { stage: 'nonsense' })), '(none)')
  assert.equal(s.asked.length, before, 'an unknown stage asks nothing')
  s.stop()
})

test('list: at most 50, newest first, even when SqwiroClaw answers 100', async () => {
  const many = Array.from({ length: 100 }, (_, i) => opp(i + 1, { createdAt: new Date(Date.UTC(2030, 0, 1, 0, i)).toISOString() }))
  const s = start(() => many)
  const lines = text(await s.tool('list')).split('\n')
  assert.equal(lines.length, 50)
  assert.ok(lines[0].startsWith('o100 '))
  s.stop()
})

test('a refused store read is an error result, never a crash; an unknown tool is one too', async () => {
  const s = start(() => {
    throw new Error('office:read is not one of its declared store scopes')
  })
  const r = await s.tool('list')
  assert.equal(r.isError, true)
  assert.match(text(r), /office:read is not one of its declared store scopes/)
  assert.equal((await s.tool('nope')).isError, true)
  s.stop()
})

test('it lists mac and cell, builds with copy (the only build a cell installs), and answers initialize with the manifest’s own version', async () => {
  assert.deepEqual(manifest.platforms, ['mac', 'cell'])
  assert.equal(manifest.build.tool, 'copy')
  const s = start(() => [])
  const { result } = await s.call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
  assert.equal(result.serverInfo.name, manifest.name)
  assert.equal(result.serverInfo.version, manifest.version)
  s.stop()
})
