import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildPromptText } from '../src/prompt.js'
import { normalizeConfig } from '../src/config.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const patch = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8')
const presetBlock = patch.slice(patch.indexOf('id: preset-design-form-institute'))

function rowNames(block) {
  return [...block.matchAll(/^\s{10}-\s+id:\s*([a-z0-9-]+)/gm)].map((m) => m[1])
}

test('cordis.patch.yml 插入两行：bundle + 造形研究院 preset', () => {
  const rows = [...patch.matchAll(/^\s{4}-\s+id:\s*([a-z0-9-]+)/gm)].map((m) => m[1])
  assert.deepEqual(rows, ['dsh-design-form-institute', 'preset-design-form-institute'])
  assert.match(presetBlock, /name:\s*'@deepseek-ai\/dsh-agent-preset'/)
  assert.match(presetBlock, /id:\s*design-form-institute/)
  assert.match(presetBlock, /^\s{8}name:\s*造形研究院\s*$/m)
  assert.match(presetBlock, /order:\s*\d+/)
})

test('专家模式预设继承 DSH 0.4 标准模式能力并挂载本插件技能', () => {
  const rows = rowNames(presetBlock)
  for (const required of [
    'persona', 'agent-instructions', 'tool-fs', 'tool-fs-search',
    'skill-filesystem', 'tool-skill', 'planning', 'compaction',
    'tool-subagent-control', 'tool-subagent', 'tool-subagent-fork',
    'tool-ask-user', 'tool-todo', 'tool-web',
  ]) {
    assert.ok(rows.includes(required), `缺少 preset 行: ${required}`)
  }
  assert.match(presetBlock, /@deepseek-ai\/dsh-tool-subagent/)
  assert.match(presetBlock, /dsh-design-form-institute\/package\.json/)
  assert.match(presetBlock, /@deepseek-ai\/dsh-agent-preset\/package\.json/)
})

test('不引用 DSH 0.4 已移除的 workflow / Ralph 工具与 workflowEngine 隔离', () => {
  for (const obsolete of [
    '@deepseek-ai/dsh-workflow-ptc',
    '@deepseek-ai/dsh-tool-workflow',
    '@deepseek-ai/dsh-client-ui-workflow-run',
    '@deepseek-ai/dsh-tool-ralph',
    '@deepseek-ai/dsh-agent-tool-presentation',
    'workflowEngine:',
  ]) {
    assert.ok(!patch.includes(obsolete), `cordis.patch.yml 仍引用已移除项: ${obsolete}`)
  }
})

test('专家模式 persona 固化 S0–S9 与三道门约束，不含可执行表达式', () => {
  const persona = presetBlock.slice(presetBlock.indexOf('id: persona'), presetBlock.indexOf('id: agent-instructions'))
  for (const keyword of ['S0', 'S9', 'pd_*', '门 A', '门 B', '门 C', 'P1', 'P8', 'provider']) {
    assert.ok(persona.includes(keyword), `persona 缺少: ${keyword}`)
  }
  assert.ok(!persona.includes('!!js'), 'persona 不应包含 !!js 表达式')
})

test('根 agent 提示词包含模式契约，防止无模式时误触发流程', () => {
  const text = buildPromptText(normalizeConfig({}))
  assert.match(text, /模式契约/)
  assert.match(text, /design-form-institute/)
  assert.match(text, /不得把日常编码、问答、闲聊当成产品设计项目/)
  assert.match(text, /先等待发起人发布项目/)
})
