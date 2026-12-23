import test from 'node:test'
import assert from 'node:assert/strict'
import {
  decideScope, planGateAQuestions, checkReviewCompleteness, checkOrthogonality,
  checkDirectionPortfolio, evaluateG1, aggregateG2, versionNext,
  checkRevisionRound, checkAutoReworkRound, budgetCheck, similarityCheck,
} from '../src/rules.js'

test('§6 范围判定：仅外观要素 → A', () => {
  const r = decideScope({
    existingProduct: true,
    newFeatures: [{ id: 'f1', name: '新配色', type: '材质', 必现: true, sizeImpact: '无', 造型驱动: true, 来源: '用户告知', confidence: 1, 待确认: false }],
  })
  assert.equal(r.recommendation, 'A')
  assert.equal(r.conflicts.length, 0)
})

test('§6 范围判定：触及结构/功能 → C（有现款）/ B（无现款）', () => {
  const feature = { id: 'f2', name: '无线充电', type: '结构', 必现: true, sizeImpact: '小', 造型驱动: true, 来源: '用户告知', confidence: 1, 待确认: false }
  assert.equal(decideScope({ existingProduct: true, newFeatures: [feature] }).recommendation, 'C')
  assert.equal(decideScope({ existingProduct: false, newFeatures: [feature] }).recommendation, 'B')
})

test('AC-7 范围建议与发起人意图冲突 → 单题提问，不自行决定', () => {
  const r = decideScope({
    existingProduct: true, userScope: 'A',
    newFeatures: [{ id: 'f2', name: '无线充电', type: '结构', 必现: true, sizeImpact: '大', 造型驱动: true, 来源: '用户告知', confidence: 1, 待确认: false }],
  })
  const plan = planGateAQuestions({ conflicts: r.conflicts, maxQuestions: 3 })
  assert.ok(r.conflicts.some((c) => c.id === 'scope-a-vs-structure'))
  assert.ok(plan.questionCount >= 1 && plan.questionCount <= 3)
  assert.equal(plan.questions[0].id, 'scope-a-vs-structure')
})

test('AC-1 有意向图且无冲突 → 门 A 0 题', () => {
  const plan = planGateAQuestions({ hasIntentImage: true, conflicts: [], maxQuestions: 3 })
  assert.equal(plan.questionCount, 0)
  assert.equal(plan.mode, 'confirm-only')
  assert.equal(plan.maxFollowUpRounds, 1)
})

test('§4.2 五项逐项结论，无据标假设', () => {
  const c = checkReviewCompleteness({})
  assert.equal(c.complete, true)
  assert.equal(c.conclusions.productType, '无依据，属假设')
  assert.equal(c.items.length, 6)
})

test('FR-4.3 正交规则：任两方向至少 2 轴不同', () => {
  const bad = [
    { id: 'd1', axes: { volume: 'compact', line: 'sharp', cmf: 'matte' } },
    { id: 'd2', axes: { volume: 'compact', line: 'sharp', cmf: 'gloss' } },
  ]
  assert.equal(checkOrthogonality(bad).ok, false)
  const good = [
    { id: 'd1', axes: { volume: 'compact', line: 'sharp', cmf: 'matte' } },
    { id: 'd2', axes: { volume: 'tall', line: 'soft', cmf: 'gloss' } },
  ]
  assert.equal(checkOrthogonality(good).ok, true)
})

test('FR-4.5 范围 B/C 必含保守 + 先锋方向', () => {
  const dirs = [
    { id: 'd1', portfolioKind: 'conservative', axes: { volume: 'a', line: 'b', cmf: 'c' } },
    { id: 'd2', portfolioKind: 'avant-garde', axes: { volume: 'x', line: 'y', cmf: 'z' } },
  ]
  assert.equal(checkDirectionPortfolio(dirs, 'B').ok, true)
  assert.equal(checkDirectionPortfolio([dirs[0]], 'C').ok, false)
})

test('AC-6 造型驱动要素未体现 → G1 判红并自动返工', () => {
  const shapeDrivenFeatures = [{ id: 'f-wireless', name: '无线充电底座', 造型驱动: true }]
  const g1 = evaluateG1({ candidateId: 'c1', reviewer: 'r1', scores: { structure: 'green' }, issues: [], evidence: ['hero.png'] }, {
    shapeDrivenFeatures, presentFeatureIds: [],
  })
  assert.equal(g1.verdict, 'red')
  assert.deepEqual(g1.missingFeatures, ['f-wireless'])
})

test('P5 未验证只给黄灯，不假装绿', () => {
  const g1 = evaluateG1({ candidateId: 'c2', reviewer: 'r2', scores: {}, issues: [], evidence: [] }, {})
  assert.equal(g1.verdict, 'yellow')
})

test('AC-12 评审分数无证据 → 聚合时作废', () => {
  const result = aggregateG2([
    { candidateId: 'c1', reviewer: 'r1', scores: { coherence: 2, proportion: 2, detail: 2, cmf: 2, identity: 2, emotion: 2, extendability: 2 }, issues: [{ title: '比例失衡' }], evidence: [] },
    { candidateId: 'c2', reviewer: 'r2', scores: { coherence: 5, proportion: 4, detail: 4, cmf: 4, identity: 4, emotion: 4, extendability: 4 }, issues: [], evidence: ['hero.png#1'] },
  ])
  assert.equal(result.invalidated.length, 1)
  assert.equal(result.invalidated[0].candidateId, 'c1')
  assert.equal(result.ranked.length, 1)
  assert.equal(result.ranked[0].candidateId, 'c2')
  assert.equal(result.ranked[0].rank, 1)
})

test('版本号规则 V1.0 → V1.1 / V2.0', () => {
  assert.equal(versionNext('V1.0', 'local'), 'V1.1')
  assert.equal(versionNext('V1.1', 'local'), 'V1.2')
  assert.equal(versionNext('V1.1', 'direction'), 'V2.0')
  assert.throws(() => versionNext('1.0', 'local'))
})

test('AC-11 修改第 3 轮不自动继续', () => {
  assert.equal(checkRevisionRound(2, 2).allow, true)
  const third = checkRevisionRound(3, 2)
  assert.equal(third.allow, false)
  assert.deepEqual(third.options, ['确认追加轮次', '调整范围', '重新发起项目'])
})

test('FR-6.6 内部自动返工 ≤2 轮，第 3 轮有限修补', () => {
  assert.equal(checkAutoReworkRound(2, 2).mode, 'full-rework')
  assert.equal(checkAutoReworkRound(3, 2).mode, 'limited-known-issues-only')
})

test('§10.4 预算硬截断', () => {
  const r = budgetCheck({ images: 24, subagents: 5, totalReworkRounds: 1 }, { maxImages: 24, maxSubagents: 60, maxTotalReworkRounds: 4 })
  assert.equal(r.ok, false)
  assert.match(r.reasons[0], /images/)
})

test('similarity_check 命中不可照搬特征', () => {
  const r = similarityCheck('极简 铝质感 隐藏光源', '极简 铝质感 隐藏光源', { doNotCopy: ['隐藏光源'] })
  assert.equal(r.ok, false)
  assert.deepEqual(r.doNotCopyHits, ['隐藏光源'])
  assert.equal(r.score, 1)
})
