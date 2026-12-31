import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const ROOT = new URL('../', import.meta.url)
const zhPath = new URL('README.md', ROOT)
const enPath = new URL('README.en.md', ROOT)

const headings = (s, mark) => s.split(/\r?\n/).filter((l) => l.startsWith(mark))
const fences = (s) => (s.match(/^```/gm) || []).length
const CJK = /[\u3400-\u9fff]/

test('中英双版文档硬性契约', () => {
  assert.ok(existsSync(zhPath), '中文主版本 README.md 必须存在')
  assert.ok(existsSync(enPath), '纯英文版 README.en.md 必须存在')
  // Normalize CRLF so the contract holds on Windows checkouts (core.autocrlf=true).
  const zh = readFileSync(zhPath, 'utf8').replace(/\r\n/g, '\n')
  const en = readFileSync(enPath, 'utf8').replace(/\r\n/g, '\n')

  // 1) Compact switch at the top: only language names, no verbose annotations.
  const zhSwitch = '**简体中文** · [English](./README.en.md)'
  const enSwitch = '**English** · [简体中文](./README.md)'
  assert.ok(zh.startsWith(`# 造形研究院（dsh-Design Form Institute）\n\n${zhSwitch}\n`), '中文版顶部只显示简洁的语言切换')
  assert.ok(en.startsWith(`# dsh-Design Form Institute\n\n${enSwitch}\n`), '英文版顶部只显示简洁的语言切换')

  // 2) Clicking through really shows English only (the switch label excepted).
  assert.equal(CJK.test(en.replace(enSwitch, '')), false, '英文版正文不得混入中文')

  // 3) The hard condition is documented in the policy section, not cluttered at the top.
  assert.match(zh, /## 文档规范（硬性条件）/)
  assert.match(en, /## Documentation policy \(hard requirement\)/)
  assert.match(zh, /主要语言/, '中文版须说明中文为主要语言')
  assert.match(en, /primary language/, '英文版须说明中文为主要语言')
  assert.match(zh, /tests\/bilingual-docs\.test\.js/)
  assert.match(en, /tests\/bilingual-docs\.test\.js/)
  assert.ok(!zh.includes('文档硬性条件：'), '中文版顶部不得堆砌说明块')
  assert.ok(!en.includes('Documentation policy (hard requirement): this repository'), '英文版顶部不得堆砌说明块')

  // 4) Structure and command parity: neither version may drift alone.
  assert.equal(headings(zh, '## ').length, headings(en, '## ').length, '两版二级章节数必须一致')
  assert.equal(headings(zh, '### ').length, headings(en, '### ').length, '两版三级章节数必须一致')
  assert.equal(fences(zh), fences(en), '两版代码块数量必须一致')

  const shared = [
    'dsh plugin --profile web add github:RaneVale/dsh-design-form-institute',
    'dsh --profile web --dump-config',
    'npm run check',
    'npm test',
    'npm pack --dry-run'
  ]
  for (const cmd of shared) {
    assert.ok(zh.includes(cmd), `中文版缺少命令：${cmd}`)
    assert.ok(en.includes(cmd), `英文版缺少命令：${cmd}`)
  }
})
