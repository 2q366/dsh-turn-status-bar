import { MODES, SCOPES } from './store.js'

const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

export { json }

export async function handle(store, request, scopeCtl) {
  const withScope = state => scopeCtl ? { ...state, scope: scopeCtl.getScope() } : state
  if (request.method === 'GET') return json(withScope(store.read()))
  if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: '需要 JSON' }, 415)
  let patch
  try { patch = await request.json() } catch { return json({ error: 'JSON 无法解析' }, 400) }
  if (!patch || typeof patch !== 'object' || (patch.mode !== undefined && !MODES.includes(patch.mode))) {
    return json({ error: '参数无效' }, 400)
  }
  if (patch.scope !== undefined) {
    if (!SCOPES.includes(patch.scope) || !scopeCtl) return json({ error: '参数无效' }, 400)
    try {
      scopeCtl.setScope(patch.scope)
      store = scopeCtl.storeFor(patch.scope)
    } catch { return json({ error: '写入失败' }, 500) }
  }
  const changed = patch.mode !== undefined || typeof patch.progress === 'string' || typeof patch.next_step === 'string'
  if (!changed) return json(withScope(store.read()))
  try { return json(withScope(store.update(patch))) } catch { return json({ error: '写入失败' }, 500) }
}
