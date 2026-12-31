import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply, name, inject } from '../index.js'

function mockCtx() {
  const tools = new Map()
  const sections = new Map()
  const skills = new Map()
  const effects = []
  return {
    tools: { register: (spec) => { tools.set(spec.name, spec); return () => tools.delete(spec.name) } },
    systemPrompt: {
      section: (s) => { sections.set(s.name, s); return () => sections.delete(s.name) },
    },
    get: (service) => service === 'skills'
      ? { register: (s) => { skills.set(s.name, s); return () => skills.delete(s.name) } }
      : undefined,
    effect: (fn) => { effects.push(fn); return () => {} },
    _tools: tools,
    _sections: sections,
    _skills: skills,
    _effects: effects,
  }
}

test('apply(ctx) 在模拟宿主中完整加载', () => {
  const root = mkdtempSync(join(tmpdir(), 'pd-proj-'))
  const dshHome = mkdtempSync(join(tmpdir(), 'pd-home-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = dshHome
  try {
    const ctx = mockCtx()
    const handle = apply(ctx, { projectsDir: root, installSkillsToHome: true })
    assert.equal(name, 'dsh-design-form-institute')
    assert.deepEqual(inject, ['tools', 'systemPrompt'])
    assert.equal(handle.toolPrefix, 'pd_')
    assert.equal(ctx._tools.size, 16)
    assert.ok(ctx._sections.has('dsh-design-form-institute'))
    assert.match(ctx._sections.get('dsh-design-form-institute').text(), /S0–S9/)
    assert.equal(handle.skills.length, 11)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
  }
})

test('工具链端到端：项目卡 → 范围判定 → 门 A 题单 → 决议 → 导出', async () => {
  const root = mkdtempSync(join(tmpdir(), 'pd-e2e-'))
  const libDir = mkdtempSync(join(tmpdir(), 'pd-e2e-lib-'))
  const dshHome = mkdtempSync(join(tmpdir(), 'pd-home-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = dshHome
  try {
    // 母文件夹手动设置在插件数据目录 settings.json（不再有默认路径）
    const dataDir = join(dshHome, 'design-form-institute')
    mkdirSync(dataDir, { recursive: true })
    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ version: 1, libraryDir: libDir, preferences: {}, imageModels: [] }), 'utf8')
    const ctx = mockCtx()
    apply(ctx, { projectsDir: root, installSkillsToHome: false })
    const t = (n) => ctx._tools.get(n)

    const init = await t('pd_project_init').execute({ project: 'Aurora', name: '台灯', productType: '灯具', form: '台式' })
    assert.equal(init.ok, true)

    const scope = await t('pd_scope_decide').execute({
      project: 'Aurora', existingProduct: true, userScope: 'A',
      newFeatures: [{ id: 'f1', name: '无线充电', type: '结构', 必现: true, sizeImpact: '大', 造型驱动: true, 来源: '用户告知', confidence: 1, 待确认: false }],
    })
    assert.equal(scope.recommendation, 'C')

    const gate = await t('pd_gate_questions').execute({ project: 'Aurora', gate: 'A', conflicts: scope.conflicts })
    assert.equal(gate.askUserQuestionArgs.questions.length, 1)
    assert.equal(gate.askUserQuestionArgs.questions[0].id, 'scope-a-vs-structure')

    const recorded = await t('pd_record_decision').execute({ project: 'Aurora', gate: 'A', decision: '确认范围 C', signer: '发起人' })
    assert.ok(recorded.at)

    const g1 = await t('pd_scorecard_aggregate').execute({
      project: 'Aurora',
      g1Cards: [{ candidateId: 'c1', reviewer: 'r1', scores: {}, verdict: 'red', issues: [{ title: '造型驱动未体现' }], evidence: ['hero.png'] }],
      g2Cards: [{ candidateId: 'c1', reviewer: 'r2', scores: { coherence: 2 }, issues: [], evidence: [] }],
      context: { shapeDrivenFeatures: [{ id: 'f1', name: '无线充电', 造型驱动: true }], presentFeatureIds: [] },
    })
    assert.equal(g1.needsRework, true)
    assert.equal(g1.g2.invalidated.length, 1)

    const round = await t('pd_revision_round').execute({ project: 'Aurora', kind: 'revision', round: 3 })
    assert.equal(round.allow, false)

    const exported = await t('pd_export_proposal').execute({ project: 'Aurora', version: 'V1.0' })
    assert.ok(exported.files.every((f) => f.ok))

    const unconfigured = await t('pd_image_generate').execute({ project: 'Aurora', prompt: 'test', outputPath: '05_效果图/a.png' })
    assert.equal(unconfigured.ok, false)
    assert.equal(unconfigured.error, 'PROVIDER_NOT_CONFIGURED')
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
  }
})

test('非法配置响亮失败', () => {
  const ctx = mockCtx()
  assert.throws(() => apply(ctx, { maxImages: -1 }), /maxImages/)
  assert.throws(() => apply(ctx, { defaultScope: 'D' }), /defaultScope/)
  assert.throws(() => apply(ctx, { providers: { imageGenerate: { type: 'invalid' } } }), /providers\.imageGenerate\.type/)
})

test('pd_image_generate 拒绝指向项目目录本身或含 NUL 的 outputPath', async () => {
  const root = mkdtempSync(join(tmpdir(), 'pd-guard-'))
  const dshHome = mkdtempSync(join(tmpdir(), 'pd-guard-home-'))
  const prev = process.env.DSH_HOME
  process.env.DSH_HOME = dshHome
  try {
    const tools = new Map()
    const ctx = {
      tools: { register: (spec) => { tools.set(spec.name, spec); return () => tools.delete(spec.name) } },
      systemPrompt: { section: () => () => {} },
      get: () => undefined,
      effect: () => () => {},
    }
    apply(ctx, { projectsDir: root, installSkillsToHome: false })
    const dot = await tools.get('pd_image_generate').execute({ project: 'Aurora', prompt: 'x', outputPath: '.' })
    assert.equal(dot.ok, false)
    assert.equal(dot.error, 'INVALID_OUTPUT_PATH')
    const nul = await tools.get('pd_image_generate').execute({ project: 'Aurora', prompt: 'x', outputPath: 'a\0.png' })
    assert.equal(nul.ok, false)
    assert.equal(nul.error, 'INVALID_OUTPUT_PATH')
  } finally {
    if (prev === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prev
  }
})
