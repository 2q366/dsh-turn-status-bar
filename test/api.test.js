import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle } from '../lib/api.js'

const state = (extra = {}) => ({ date: '2026-12-26', mode: '工作', progress: '', next_step: '', ...extra })
const makeStore = (init, log) => ({
  read: () => ({ ...init }),
  update: (patch) => {
    log.push(patch)
    return { ...init, ...(typeof patch.progress === 'string' ? { progress: patch.progress } : {}), ...(patch.mode ? { mode: patch.mode } : {}) }
  },
})
const req = (method, body) => new Request('http://x/api/status-bar?sessionId=s1', {
  method,
  ...(body !== undefined ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
})

test('GET 返回当日状态并带当前作用域', async () => {
  const ctl = { getScope: () => 'workspace', setScope: () => { throw new Error('no') }, storeFor: () => { throw new Error('no') } }
  const res = await handle(makeStore(state(), []), req('GET'), ctl)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.scope, 'workspace')
  assert.equal(body.progress, '')
})

test('POST 只改 scope：切换后返回新作用域的状态，不写入', async () => {
  let scope = 'workspace'
  const log = []
  let used
  const stores = { workspace: makeStore(state({ progress: '旧' }), log), session: makeStore(state({ progress: '新' }), log) }
  const ctl = { getScope: () => scope, setScope: s => { scope = s }, storeFor: s => { used = s; return stores[s] } }
  const res = await handle(stores.workspace, req('POST', { scope: 'session' }), ctl)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(scope, 'session')
  assert.equal(used, 'session')
  assert.equal(body.scope, 'session')
  assert.equal(body.progress, '新')
  assert.equal(log.length, 0)
})

test('POST 非法 scope 返回 400，非 JSON 返回 415', async () => {
  let called = false
  const ctl = { getScope: () => 'workspace', setScope: () => { called = true }, storeFor: () => makeStore(state(), []) }
  const bad = await handle(makeStore(state(), []), req('POST', { scope: 'nope' }), ctl)
  assert.equal(bad.status, 400)
  const plain = await handle(makeStore(state(), []), new Request('http://x/api/status-bar?sessionId=s1', { method: 'POST', body: 'x' }), ctl)
  assert.equal(plain.status, 415)
  assert.equal(called, false)
})

test('POST 带 scope 与 progress：切换后写入新作用域', async () => {
  let scope = 'workspace'
  const log = []
  const stores = { workspace: makeStore(state(), log), session: makeStore(state(), log) }
  const ctl = { getScope: () => scope, setScope: s => { scope = s }, storeFor: s => stores[s] }
  const res = await handle(stores.workspace, req('POST', { scope: 'session', progress: '写测试' }), ctl)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.progress, '写测试')
  assert.equal(body.scope, 'session')
  assert.equal(log.length, 1)
  assert.equal(log[0].progress, '写测试')
})
