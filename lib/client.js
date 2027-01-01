window.__ModuleLoader__.load({ id: 'dsh-turn-status-bar', factory: (require) => {
  const React = require('react')
  const h = React.createElement
  const { useState, useEffect, useRef, useCallback } = React
  const SCOPES = [
    ['workspace', '工作区'],
    ['session', '会话'],
    ['global', '全局'],
  ]
  const SCOPE_TITLE = '作用域：工作区＝同一工作区的会话共享；会话＝每个会话独立；全局＝全部共享'

  const CSS = `
.dsb{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;box-sizing:border-box;align-self:center;width:calc(100% - 2 * var(--dsh-composer-side-clearance,16px));max-width:var(--dsh-composer-card-max-width,100%);margin:0 auto;padding:4px 8px;font-size:12px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.dsb button{font:inherit;cursor:pointer;color:inherit;background:transparent;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:1px 8px;white-space:nowrap}
.dsb button:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsb button:focus-visible,.dsb input:focus-visible,.dsb select:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
.dsb button:disabled{opacity:.5;cursor:default}
.dsb .dsb-mode b{color:var(--dsw-alias-state-business-primary)}
.dsb .dsb-mode span{opacity:.45}
.dsb .dsb-text{flex:1;min-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsb input{flex:1;min-width:140px;font:inherit;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:2px 8px}
.dsb select{font:inherit;cursor:pointer;color:inherit;background:transparent;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:1px 6px}
.dsb select:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsb select:disabled{opacity:.5;cursor:default}
.dsb .dsb-err{color:var(--dsw-alias-state-error-primary)}`

  async function call(sessionId, patch) {
    const send = globalThis.__DSH_TRANSPORT__?.fetch ?? ((input, init) => fetch(input, init))
    const init = patch && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) }
    const res = await send(new URL(`api/status-bar?sessionId=${encodeURIComponent(sessionId)}`, document.baseURI), init || {})
    if (!res.ok) throw new Error(String(res.status))
    return res.json()
  }

  function StatusBar({ sessionId }) {
    const [state, setState] = useState(null)
    const [draft, setDraft] = useState(null)
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    // 请求序号：丢弃晚到的旧响应，避免点击后被轮询盖回去
    const seq = useRef(0)

    const sync = useCallback(async (patch) => {
      const id = ++seq.current
      try {
        const next = await call(sessionId, patch)
        if (id === seq.current) { setState(next); setError('') }
        return true
      } catch {
        if (id === seq.current) setError(patch ? '保存失败' : '状态读取失败')
        return false
      }
    }, [sessionId])

    // set_status 在后台改状态，靠轮询刷新
    useEffect(() => {
      const refresh = () => { if (document.visibilityState === 'visible') sync() }
      sync()
      const timer = setInterval(refresh, 3000)
      window.addEventListener('focus', refresh)
      return () => { clearInterval(timer); window.removeEventListener('focus', refresh) }
    }, [sync])

    const save = async (patch) => {
      setBusy(true)
      const ok = await sync(patch)
      setBusy(false)
      return ok
    }
    const submit = async () => { if (await save(draft)) setDraft(null) }

    const style = h('style', null, CSS)
    if (!state) return h('div', { className: 'dsb' }, style, error || '状态读取中…')

    const work = state.mode === '工作'
    const toggle = h('button', {
      type: 'button', className: 'dsb-mode', disabled: busy,
      title: '点击切换模式', 'aria-label': `当前${state.mode}，点击切换`,
      onClick: () => save({ mode: work ? '闲聊' : '工作' }),
    }, work ? h('b', null, '工作') : h('span', null, '工作'), ' ⇄ ', work ? h('span', null, '闲聊') : h('b', null, '闲聊'))

    // 作用域：工作区 / 会话 / 全局，选完立即生效并保存在本机
    const scopeSelect = h('select', {
      className: 'dsb-scope', value: state.scope || 'workspace', disabled: busy,
      title: SCOPE_TITLE, 'aria-label': '作用域',
      onChange: e => { setDraft(null); save({ scope: e.target.value }) },
    }, SCOPES.map(([value, label]) => h('option', { key: value, value }, label)))

    const input = (key, label) => h('input', {
      value: draft[key], placeholder: label, 'aria-label': label, maxLength: 200,
      onChange: e => setDraft({ ...draft, [key]: e.target.value }),
      onKeyDown: (e) => {
        if (e.nativeEvent.isComposing) return // 中文输入法选词时的回车
        if (e.key === 'Enter') { e.preventDefault(); submit() }
        if (e.key === 'Escape') setDraft(null)
      },
    })
    const button = (label, onClick) => h('button', { type: 'button', disabled: busy, onClick }, label)

    const summary = state.progress || state.next_step
      ? `进度：${state.progress || '—'}　下一步：${state.next_step || '—'}`
      : '今日尚未设置'

    return h('div', { className: 'dsb', 'data-status-bar': '' }, style, toggle, scopeSelect,
      draft
        ? [h(React.Fragment, { key: 'edit' }, input('progress', '今日进度'), input('next_step', '下一步'),
            button('保存', submit), button('取消', () => setDraft(null)))]
        : [h('span', { key: 'text', className: 'dsb-text', title: summary }, summary),
            h(React.Fragment, { key: 'btn' }, button('编辑', () => setDraft({ progress: state.progress, next_step: state.next_step })))],
      error && h('span', { className: 'dsb-err', role: 'alert' }, error))
  }

  // key 保证切换会话时整体重置，不把上一个会话的草稿带过去
  const Scoped = props => h(StatusBar, { key: props.sessionId, sessionId: props.sessionId })

  return {
    name: 'status-bar',
    inject: ['slots'],
    apply(ctx) {
      ctx.slots.inject('conversation.input.dock', () =>
        ctx.slots.register({ name: 'conversation.input.dock', id: 'status-bar', order: -10, inject: sessionId => ({ sessionId }) }, Scoped))
    },
  }
} })
