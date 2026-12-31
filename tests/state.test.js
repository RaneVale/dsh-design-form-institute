import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStore, PROJECT_DIRS, PROJECT_FILES } from '../src/state.js'

function tempStore() {
  const root = mkdtempSync(join(tmpdir(), 'pd-test-'))
  return createStore({ root, config: { maxImages: 2, maxSubagents: 5, maxTotalReworkRounds: 3 } })
}

test('§9 目录结构', () => {
  const store = tempStore()
  const dir = store.ensureProject('Aurora')
  for (const sub of PROJECT_DIRS) assert.ok(existsSync(join(dir, sub)), sub)
  assert.ok(PROJECT_FILES.includes('11_项目纪要.md'))
})

test('P8 只出新文件，绝不覆盖用户源文件', () => {
  const store = tempStore()
  const first = store.safeWrite('Aurora', '00_项目卡.md', '# 原始内容')
  assert.equal(first.ok, true)
  const second = store.safeWrite('Aurora', '00_项目卡.md', '# 覆盖内容')
  assert.equal(second.ok, false)
  assert.equal(second.reason, 'FILE_EXISTS')
})

test('门禁决议留痕带签署人与时间', () => {
  const store = tempStore()
  const record = store.recordDecision('Aurora', { gate: 'A', signer: '发起人', decision: '确认范围 C', resolution: 'brief v1' })
  assert.ok(record.at)
  const decisions = store.readState('Aurora', 'decisions')
  assert.equal(decisions.gates.length, 1)
  assert.equal(decisions.gates[0].gate, 'A')
})

test('预算硬上限计数', () => {
  const store = tempStore()
  assert.equal(store.consumeBudget('Aurora', 'images').ok, true)
  assert.equal(store.consumeBudget('Aurora', 'images').ok, true)
  assert.equal(store.consumeBudget('Aurora', 'images').reason, 'BUDGET_EXCEEDED')
})

test('safeWrite 拒绝将目标指向项目目录本身', () => {
  const store = tempStore()
  assert.throws(() => store.safeWrite('Aurora', '.', '内容'), /路径越界/)
})
