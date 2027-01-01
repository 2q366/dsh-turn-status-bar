import { dshPath } from '@deepseek-ai/dsh-home-paths'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { handle, json } from './api.js'
import { createScopeSetting, createStore, renderStatus, scopeDir } from './store.js'

export const name = 'status-bar'
export const inject = ['agents', 'tools']

const ROUTE = '/api/status-bar'

export function apply(ctx, config) {
  // cordis.patch.yml 里的 scope 是默认值；状态条上选的作用域存本机文件，优先于它
  const scopeSetting = createScopeSetting(() => dshPath('data', 'status-bar', 'scope.json'), config?.scope)
  const storeFor = (header, scope = scopeSetting.get()) =>
    createStore(() => dshPath('data', 'status-bar', ...scopeDir(scope, header)))
  /** session -> 已注入过的 turn 号 */
  const injected = new WeakMap()

  ctx.on('agent/pre-step', async ({ agent, turn, signal }, next) => {
    const decision = await next()
    if (decision.kind === 'reject' || signal.aborted) return decision
    // 只在带真人消息的步骤注入；后台通知、子代理消息不触发
    if (!decision.messages.some(m => m.source.kind === 'user')) return decision
    if (injected.get(agent.session) === turn) return decision
    injected.set(agent.session, turn)
    const now = new Date()
    const text = renderStatus(storeFor(agent.session.header).read(now), now)
    return {
      ...decision,
      messages: [...decision.messages, createUserMessage({
        content: [{ type: 'text', text }],
        source: { kind: name, form: 'snapshot', sections: [{ name, text }] },
      })],
    }
  }, { prepend: true })

  ctx.tools.register(defineTool({
    name: 'set_status',
    description: '更新状态条里的今日进度和下一步。未传的字段保持不变，空字符串表示清空。',
    parameters: {
      progress: { type: 'string', description: '今日进度' },
      next_step: { type: 'string', description: '下一步（1 项待办）' },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      if (!exec.agent) throw new Error('set_status 只能在会话中调用')
      if (args.progress === undefined && args.next_step === undefined) {
        throw new Error('set_status 需要 progress 或 next_step 至少一项')
      }
      const s = storeFor(exec.agent.session.header).update({ progress: args.progress, next_step: args.next_step })
      return `已更新 ${s.date}\n进度：${s.progress}\n下一步：${s.next_step}`
    },
  }))

  // 面板接口：仅在有 Web/桌面连接层时挂载；鉴权由 DSH 的 /api 通道负责
  ctx.inject(['connection', 'sessions', 'sessionPersistence'], (web) => {
    // 打开历史会话时它可能还没载入内存，回退到读持久化的会话头
    const headerOf = async id => web.sessions.get(id)?.header ?? (await web.sessionPersistence.stat(id))?.header
    web.connection.fetch.register({
      path: ROUTE,
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const id = new URL(request.url).searchParams.get('sessionId')
        let header
        try { header = id ? await headerOf(id) : undefined } catch { header = undefined }
        if (!header) return json({ error: '找不到会话' }, 404)
        return handle(storeFor(header), request, {
          getScope: () => scopeSetting.get(),
          setScope: scope => scopeSetting.set(scope),
          storeFor: scope => storeFor(header, scope),
        })
      },
    })
  })
}

export { handle }
