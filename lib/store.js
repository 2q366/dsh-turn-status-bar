import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const MODES = ['工作', '闲聊']
const WEEK = ['日', '一', '二', '三', '四', '五', '六']
const MAX_CHARS = 200
const pad = n => String(n).padStart(2, '0')

/** 系统本地日期 YYYY-MM-DD */
export const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** 压成单行并限长，避免破坏注入格式 */
const clean = v => typeof v === 'string' ? [...v.replace(/\s+/g, ' ').trim()].slice(0, MAX_CHARS).join('') : ''

/** @param {() => string} dir 数据目录（惰性解析，出错也只影响读写） */
export function createStore(dir) {
  const fileOf = date => join(dir(), `${date}.json`)

  function read(now = new Date()) {
    const date = dateKey(now)
    let raw
    try { raw = JSON.parse(readFileSync(fileOf(date), 'utf8')) } catch { raw = undefined }
    return {
      date,
      mode: MODES.includes(raw?.mode) ? raw.mode : MODES[0],
      progress: clean(raw?.progress),
      next_step: clean(raw?.next_step),
    }
  }

  /** 只改传入的字段；写失败会抛错，由调用方处理 */
  function update(patch, now = new Date()) {
    const state = read(now)
    if (MODES.includes(patch.mode)) state.mode = patch.mode
    if (typeof patch.progress === 'string') state.progress = clean(patch.progress)
    if (typeof patch.next_step === 'string') state.next_step = clean(patch.next_step)
    const file = fileOf(state.date)
    mkdirSync(dir(), { recursive: true })
    writeFileSync(`${file}.tmp`, JSON.stringify(state, null, 2), 'utf8')
    renameSync(`${file}.tmp`, file)
    return state
  }

  return { read, update }
}

export const SCOPES = ['workspace', 'session', 'global']
const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 16)

/** 会话头 -> 数据子目录；没有工作目录的会话按会话隔离 */
export function scopeDir(scope, header) {
  if (scope === 'global') return []
  if (scope === 'workspace' && header.cwd) return [`ws-${hash(header.cwd)}`]
  return [`s-${hash(header.id)}`]
}

/** 状态条上选的作用域存本机文件；没有或非法时回退默认值 */
export function createScopeSetting(file, fallback = 'workspace') {
  const def = SCOPES.includes(fallback) ? fallback : 'workspace'
  return {
    get() {
      try {
        const scope = JSON.parse(readFileSync(file(), 'utf8'))?.scope
        if (SCOPES.includes(scope)) return scope
      } catch {}
      return def
    },
    set(scope) {
      if (!SCOPES.includes(scope)) throw new Error('invalid scope')
      const f = file()
      mkdirSync(dirname(f), { recursive: true })
      writeFileSync(`${f}.tmp`, JSON.stringify({ scope }, null, 2), 'utf8')
      renameSync(`${f}.tmp`, f)
      return scope
    },
  }
}

export function renderStatus(state, now) {
  const head = `【当前状态】${dateKey(now)}（周${WEEK[now.getDay()]}）${pad(now.getHours())}:${pad(now.getMinutes())} ｜ ${state.mode}`
  if (!state.progress && !state.next_step) return `${head} ｜ 今日尚未设置`
  return `${head} ｜ 进度：${state.progress || '—'} ｜ 下一步：${state.next_step || '—'}`
}
