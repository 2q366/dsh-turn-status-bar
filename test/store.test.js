import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createScopeSetting, createStore, renderStatus, scopeDir } from '../lib/store.js'

const tmp = () => mkdtempSync(join(tmpdir(), 'dsb-'))
const day1 = new Date(2026, 11, 26, 9, 5)
const day2 = new Date(2026, 11, 27, 0, 0)

test('空状态与有状态的单行注入格式', () => {
  const dir = tmp(); const s = createStore(() => dir)
  assert.equal(renderStatus(s.read(day1), day1), '【当前状态】2026-12-26（周六）09:05 ｜ 工作 ｜ 今日尚未设置')
  s.update({ progress: '搭建插件骨架' }, day1)
  assert.equal(renderStatus(s.read(day1), day1), '【当前状态】2026-12-26（周六）09:05 ｜ 工作 ｜ 进度：搭建插件骨架 ｜ 下一步：—')
  s.update({ next_step: '验证注入' }, day1)
  assert.equal(renderStatus(s.read(day1), day1), '【当前状态】2026-12-26（周六）09:05 ｜ 工作 ｜ 进度：搭建插件骨架 ｜ 下一步：验证注入')
})
test('部分更新、单行化、清空', () => {
  const dir = tmp(); const s = createStore(() => dir)
  s.update({ progress: '写完\n第一章', next_step: '复习' }, day1)
  s.update({ mode: '闲聊' }, day1)
  assert.deepEqual(s.read(day1), { date: '2026-12-26', mode: '闲聊', progress: '写完 第一章', next_step: '复习' })
  assert.equal(s.update({ next_step: '' }, day1).next_step, '')
})
test('跨天不沿用', () => {
  const dir = tmp(); const s = createStore(() => dir)
  s.update({ progress: 'x', mode: '闲聊' }, day1)
  assert.deepEqual(s.read(day2), { date: '2026-12-27', mode: '工作', progress: '', next_step: '' })
})
test('坏文件按空状态；目录不可写时读不抛错、写抛错', () => {
  const dir = tmp(); writeFileSync(join(dir, '2026-12-26.json'), '{oops')
  assert.equal(createStore(() => dir).read(day1).progress, '')
  const blocked = join(dir, 'file'); writeFileSync(blocked, '')
  const s = createStore(() => blocked)
  assert.equal(s.read(day1).progress, '')
  assert.throws(() => s.update({ progress: 'a' }, day1))
})
test('范围划分', () => {
  const a = { id: 'a', cwd: '/w1' }, b = { id: 'b', cwd: '/w1' }, c = { id: 'c', cwd: '/w2' }
  assert.deepEqual(scopeDir('workspace', a), scopeDir('workspace', b))
  assert.notDeepEqual(scopeDir('workspace', a), scopeDir('workspace', c))
  assert.notDeepEqual(scopeDir('session', a), scopeDir('session', b))
  assert.deepEqual(scopeDir('workspace', { id: 'a' }), scopeDir('session', a))
  assert.deepEqual(scopeDir('global', a), [])
})
test('长度上限按字段计算：进度、下一步各 200 字，整行可超过 200 字且仍为单行', () => {
  const dir = tmp(); const s = createStore(() => dir)
  const updated = s.update({ mode: '闲聊', progress: '甲'.repeat(250), next_step: '乙'.repeat(250) }, day1)
  assert.equal(updated.progress, '甲'.repeat(200))
  assert.equal(updated.next_step, '乙'.repeat(200))
  const line = renderStatus(s.read(day1), day1)
  assert.equal(line.includes('\n'), false)
  assert.equal(line, '【当前状态】2026-12-26（周六）09:05 ｜ 闲聊 ｜ 进度：' + '甲'.repeat(200) + ' ｜ 下一步：' + '乙'.repeat(200))
  assert.equal(line.length, 443)
})

test('createScopeSetting：没有文件时用默认值，非法文件回退默认值', () => {
  const dir = tmp()
  assert.equal(createScopeSetting(() => join(dir, 'none.json'), 'session').get(), 'session')
  assert.equal(createScopeSetting(() => join(dir, 'none.json'), 'bad').get(), 'workspace')
  writeFileSync(join(dir, 'bad.json'), JSON.stringify({ scope: 'nope' }))
  assert.equal(createScopeSetting(() => join(dir, 'bad.json'), 'session').get(), 'session')
})
test('createScopeSetting：set 后 get 返回新值并创建目录；非法值抛错', () => {
  const dir = tmp()
  const setting = createScopeSetting(() => join(dir, 'sub', 'scope.json'), 'workspace')
  setting.set('session')
  assert.equal(setting.get(), 'session')
  setting.set('global')
  assert.equal(setting.get(), 'global')
  assert.throws(() => setting.set('bad'))
})
