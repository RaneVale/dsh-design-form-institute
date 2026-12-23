/**
 * 确定性规则引擎（§5 / §6 / §7 / §10.2 / §11 / §12）。
 *
 * 范围判定、正交检查、门题量、G1 硬否决、G2 证据聚合、版本号、轮次与预算
 * 全部由纯代码实现，不交给模型自由发挥。
 */

export const STRUCTURAL_TYPES = new Set(['功能', '结构', '界面', '合规'])
export const APPEARANCE_TYPES = new Set(['材质', '场景'])
export const G1_DOMAINS = ['structure', 'process', 'cost', 'reg', 'assembly', 'ergonomics', 'ip']
export const G2_DIMENSIONS = ['coherence', 'proportion', 'detail', 'cmf', 'identity', 'emotion', 'extendability']
export const G2_WEIGHTS = Object.freeze({
  coherence: 1.2, proportion: 1.2, detail: 1.0, cmf: 1.0,
  identity: 1.1, emotion: 0.9, extendability: 0.8,
})

const REDESIGN_PATTERN = /推倒重来|重新构想|重做|全新|彻底改|redesign|rebuild|from scratch/i
const UPGRADE_PATTERN = /升级|改良|延续|微调|换色|迭代|upgrade|refresh|facelift/i
const OPPOSITE_PATTERN = /完全相反|反其道|摒弃现款|彻底抛弃/i

function normalizeFeature(feature = {}) {
  return {
    id: feature.id ?? '',
    name: feature.name ?? '',
    type: feature.type ?? '材质',
    mustAppear: feature.必现 ?? feature.mustAppear ?? false,
    sizeImpact: feature['体积/位置影响'] ?? feature.sizeImpact ?? '无',
    shapeDriven: feature.造型驱动 ?? feature.shapeDriven ?? false,
    source: feature.来源 ?? feature.source ?? 'AI推断',
    confidence: Number(feature.confidence ?? 0),
    unconfirmed: feature.待确认 ?? feature.unconfirmed ?? feature.source === 'AI推断',
  }
}

/**
 * §6 改造范围判定（S1 建议 / 门 A 确认）。
 * 首要依据：新要素是否触及结构/功能/交互。
 */
export function decideScope(input = {}) {
  const existingProduct = Boolean(input.existingProduct)
  const features = (input.newFeatures ?? []).map(normalizeFeature)
  const intentText = typeof input.intent === 'string'
    ? input.intent
    : [input.intent?.words, input.intent?.text, input.intent?.summary].filter(Boolean).join(' ')
  const userScope = input.userScope === 'A' || input.userScope === 'B' || input.userScope === 'C'
    ? input.userScope : null

  const structuralFeatures = features.filter((f) =>
    STRUCTURAL_TYPES.has(f.type) || ['大', 'big', 'large'].includes(String(f.sizeImpact)))
  const appearanceFeatures = features.filter((f) =>
    APPEARANCE_TYPES.has(f.type) || (f.type === '造型' && !structuralFeatures.includes(f)))
  const hasRedesignIntent = REDESIGN_PATTERN.test(intentText)
  const hasUpgradeIntent = UPGRADE_PATTERN.test(intentText)
  const hasOppositeStyle = OPPOSITE_PATTERN.test(intentText) || input.intent?.oppositeOfExisting === true
  const hasNewInterface = /新增接口|增加接口|新接口|additional port/i.test(intentText)

  let suggested
  const reasons = []
  if (!existingProduct) {
    suggested = 'B'
    reasons.push('无现款产品作为升级基准，默认按推倒重来（B）处理')
  } else if (hasRedesignIntent && hasUpgradeIntent) {
    suggested = 'C'
    reasons.push('同时存在“小改升级”与“重新构想”诉求，按两者都要（C）并行')
  } else if (hasRedesignIntent) {
    suggested = 'B'
    reasons.push('意向明确要求重新构想，按推倒重来（B）处理；保留品牌识别锚点')
  } else if (structuralFeatures.length > 0) {
    suggested = 'C'
    reasons.push(`新要素触及结构/功能/交互（${structuralFeatures.map((f) => f.name || f.id).join('、')}），按两者都要（C）处理`)
  } else if (appearanceFeatures.length > 0 || features.length === 0) {
    suggested = 'A'
    reasons.push(features.length === 0
      ? '无结构/功能新要素，默认按外观升级（A）建议，待门 A 确认'
      : `新要素仅涉及外观/材质/场景（${appearanceFeatures.map((f) => f.name || f.id).join('、')}），按外观升级（A）建议`)
  } else {
    suggested = 'A'
    reasons.push('无充分结构证据，保守建议外观升级（A）')
  }

  const conflicts = []
  const effectiveScope = userScope ?? suggested
  if (effectiveScope === 'A' && structuralFeatures.length > 0) {
    conflicts.push({
      id: 'scope-a-vs-structure',
      severity: 'high',
      question: `改造范围为「外观升级 A」，但新要素「${structuralFeatures.map((f) => f.name || f.id).join('、')}」触及结构/功能/交互，是否改为 B 或 C？`,
      options: ['改为 B（推倒重来）(Recommended)', '改为 C（两者都要）', '保持 A，移除该要素'],
      recommendation: '改为 B（推倒重来）(Recommended)',
      evidence: structuralFeatures.map((f) => f.id || f.name),
    })
  }
  if (effectiveScope === 'A' && hasNewInterface) {
    conflicts.push({
      id: 'scope-a-vs-new-interface',
      severity: 'high',
      question: '范围 A 冻结现款结构与接口，但意图中出现“新增接口”，是否调整范围？',
      options: ['改为 C 并解冻接口 (Recommended)', '保持 A，取消新增接口'],
      recommendation: '改为 C 并解冻接口 (Recommended)',
      evidence: ['intent:新增接口'],
    })
  }
  if (effectiveScope === 'A' && hasOppositeStyle) {
    conflicts.push({
      id: 'scope-a-vs-opposite-style',
      severity: 'high',
      question: '范围 A 要求冻结现款识别锚点，但意向风格与现款语言完全相反，如何取舍？',
      options: ['改为 B（保留品牌锚点、重建造型）(Recommended)', '保持 A，仅改良 CMF 与细节'],
      recommendation: '改为 B（保留品牌锚点、重建造型）(Recommended)',
      evidence: ['intent:oppositeOfExisting'],
    })
  }
  // 已有更具体的范围冲突（如 scope-a-vs-structure）时不重复出题，满足 AC-7 单题提问
  if (userScope && userScope !== suggested && conflicts.length === 0) {
    conflicts.push({
      id: 'scope-recommendation-vs-intent',
      severity: 'medium',
      question: `工作流依据新要素与现款信息建议范围 ${suggested}，而发起人指定 ${userScope}，请确认以哪个为准？`,
      options: [`采用建议 ${suggested} (Recommended)`, `保持发起人指定 ${userScope}`],
      recommendation: `采用建议 ${suggested} (Recommended)`,
      evidence: reasons,
    })
  }

  return {
    recommendation: suggested,
    effectiveScope,
    rationale: reasons.join('；'),
    conflicts,
    evidence: {
      existingProduct,
      structuralFeatures: structuralFeatures.map((f) => f.id || f.name),
      appearanceFeatures: appearanceFeatures.map((f) => f.id || f.name),
      userScope,
    },
  }
}

/**
 * §8 门 A 提问规划：有图无冲突 0 题；仅问真正缺口/冲突/范围歧义；≤3 题；最多 1 轮追问。
 */
export function planGateAQuestions({ conflicts = [], briefFields = [], hasIntentImage = false, maxQuestions = 3 } = {}) {
  const cap = Math.min(Math.max(0, Number(maxQuestions) || 0), 3)
  const questions = []
  const seen = new Set()
  for (const conflict of conflicts) {
    if (questions.length >= cap) break
    const id = conflict.id || `conflict-${questions.length + 1}`
    if (seen.has(id)) continue
    seen.add(id)
    questions.push({
      id,
      header: '范围冲突',
      question: conflict.question,
      options: (conflict.options ?? ['确认 (Recommended)', '调整']).map((label) => ({ label })),
      recommendation: conflict.recommendation ?? conflict.options?.[0],
    })
  }
  // 只有影响体积/结构且来源为推断、未确认的新要素才值得补问（§7）
  for (const field of briefFields) {
    if (questions.length >= cap) break
    if (!field.unconfirmed || field.confirmed === true) continue
    if (!['大', 'big', 'large'].includes(String(field.sizeImpact))) continue
    const id = `feature-${field.id || field.name || questions.length + 1}`
    if (seen.has(id)) continue
    seen.add(id)
    questions.push({
      id,
      header: '新要素确认',
      question: `推断的新要素「${field.name || field.id}」可能影响体积/结构，是否纳入？`,
      options: [{ label: '纳入 (Recommended)' }, { label: '不纳入' }],
      recommendation: '纳入 (Recommended)',
    })
  }
  return {
    mode: questions.length === 0 ? 'confirm-only' : 'questions',
    questionCount: questions.length,
    questions,
    maxFollowUpRounds: 1,
    note: hasIntentImage && questions.length === 0
      ? '有意向图且无冲突：0 题，只输出确认卡'
      : '仅门 A 可提问；每题带 id/选项/推荐项，支持自由输入',
  }
}

/**
 * §4.2 五项审视规则：逐项有结论，无据标“无依据，属假设”。
 */
export function checkReviewCompleteness(review = {}) {
  const items = ['productType', 'existingProduct', 'competitors', 'styleIntent', 'newFeatures', 'scopeRecommendation']
  const conclusions = {
    productType: review.productType ?? '无依据，属假设',
    existingProduct: review.existingProduct ?? '无依据，属假设',
    competitors: Array.isArray(review.competitors) && review.competitors.length ? review.competitors : '无依据，属假设',
    styleIntent: review.styleDnaSource ?? review.intent ?? '无依据，属假设',
    newFeatures: Array.isArray(review.newFeatures) ? review.newFeatures : '无依据，属假设',
    scopeRecommendation: review.scopeRecommendation ?? '无依据，属假设',
  }
  return {
    complete: items.every((k) => conclusions[k] !== undefined && conclusions[k] !== null),
    items,
    conclusions,
  }
}

/**
 * FR-4.3 正交规则：任两方向在「体量姿态 × 线条性格 × CMF 策略」≥2 轴不同。
 */
export function checkOrthogonality(directions = []) {
  const axes = ['volume', 'line', 'cmf']
  const violations = []
  for (let i = 0; i < directions.length; i++) {
    for (let j = i + 1; j < directions.length; j++) {
      const a = directions[i].axes ?? {}
      const b = directions[j].axes ?? {}
      const diff = axes.filter((axis) => a[axis] !== b[axis])
      if (diff.length < 2) {
        violations.push({
          pair: [directions[i].id, directions[j].id],
          diffAxes: diff,
          reason: `仅 ${diff.length} 轴不同（需 ≥2 轴）`,
        })
      }
    }
  }
  return { ok: violations.length === 0, violations, rule: '任两方向在体量/线条/CMF 三轴中至少 2 轴不同' }
}

/**
 * FR-4.5 范围 B/C 必含 1 个保守方向 + 1 个先锋方向。
 */
export function checkDirectionPortfolio(directions = [], scope = 'B') {
  if (scope === 'A') return { ok: directions.length >= 1 && directions.length <= 2, reason: '范围 A 为 1–2 个现款变体' }
  const kinds = new Set(directions.map((d) => d.portfolioKind ?? d.temperament ?? '').filter(Boolean))
  const hasConservative = kinds.has('conservative') || kinds.has('保守')
  const hasAvantGarde = kinds.has('avant-garde') || kinds.has('先锋')
  return {
    ok: hasConservative && hasAvantGarde,
    hasConservative,
    hasAvantGarde,
    reason: '范围 B/C 必含 1 个保守方向 + 1 个先锋方向',
  }
}

/**
 * FR-6.1 / FR-6.2 落地门 G1：六域红黄绿 + 硬否决。
 * 硬否决条件：违规、不可制造、超成本阈值、IP 高风险、关键功能不可实现、造型驱动要素未体现。
 */
export function evaluateG1(scorecard = {}, context = {}) {
  const scores = scorecard.scores ?? {}
  const issues = Array.isArray(scorecard.issues) ? scorecard.issues : []
  const evidence = Array.isArray(scorecard.evidence) ? scorecard.evidence : []
  const redIssues = issues.filter((i) => i.level === 'red' || i.verdict === 'red')
  const yellowIssues = issues.filter((i) => i.level === 'yellow' || i.verdict === 'yellow')
  const missingDomains = G1_DOMAINS.filter((d) => scores[d] === undefined)
  const reasons = []

  if (redIssues.length) reasons.push(`存在 ${redIssues.length} 项红灯问题：${redIssues.map((i) => i.title || i.id).join('、')}`)
  for (const domain of G1_DOMAINS) {
    if (scores[domain] === 'red' || scores[domain] === 1) reasons.push(`域 ${domain} 判定红灯`)
  }
  const costOver = typeof context.costThreshold === 'number'
    && typeof context.cost === 'number' && context.cost > context.costThreshold
  if (costOver) reasons.push(`成本 ${context.cost} 超过阈值 ${context.costThreshold}`)
  if (context.criticalFunctionAchievable === false) reasons.push('关键功能不可实现')

  const requiredFeatures = (context.shapeDrivenFeatures ?? []).map(normalizeFeature)
  const present = new Set(context.presentFeatureIds ?? scorecard.presentFeatureIds ?? [])
  const missingFeatures = requiredFeatures.filter((f) => f.shapeDriven && !present.has(f.id))
  if (missingFeatures.length) {
    reasons.push(`造型驱动要素未在效果图体现：${missingFeatures.map((f) => f.name || f.id).join('、')}`)
  }
  const evidenceMissing = (redIssues.length > 0 || yellowIssues.length > 0) && evidence.length === 0
  if (evidenceMissing) reasons.push('扣分/否决缺少图上证据（按 P2 聚合时作废并要求补证据）')

  const hardRed = redIssues.length > 0
    || G1_DOMAINS.some((d) => scores[d] === 'red' || scores[d] === 1)
    || costOver
    || context.criticalFunctionAchievable === false
    || missingFeatures.length > 0
  // P5：未验证就写未验证，只给黄灯，不假装绿
  const verdict = hardRed ? 'red' : (evidenceMissing || yellowIssues.length > 0 || missingDomains.length > 0 ? 'yellow' : 'green')

  return {
    candidateId: scorecard.candidateId,
    reviewer: scorecard.reviewer,
    verdict,
    reasons,
    missingDomains,
    missingFeatures: missingFeatures.map((f) => f.id || f.name),
    issues,
    evidence,
    requiresEvidence: evidenceMissing,
  }
}

/**
 * FR-6.3 / FR-6.4 / AC-12 审美门 G2：1–5 分带锚点；无证据扣分聚合时作废。
 */
export function aggregateG2(scorecards = []) {
  const invalidated = []
  const validated = []
  for (const card of scorecards) {
    const scores = card.scores ?? {}
    const deductions = card.issues ?? []
    const evidence = Array.isArray(card.evidence) ? card.evidence.filter(Boolean) : []
    const badDeductions = deductions.filter((d) => !d.evidence || (Array.isArray(d.evidence) && d.evidence.length === 0))
    const lowScores = G2_DIMENSIONS.filter((d) => typeof scores[d] === 'number' && scores[d] < 4)
    const hasEvidence = evidence.length > 0
      || (deductions.length > 0 && deductions.every((d) => Array.isArray(d.evidence) && d.evidence.length > 0))
    if ((badDeductions.length > 0 || lowScores.length > 0) && !hasEvidence) {
      invalidated.push({ candidateId: card.candidateId, reviewer: card.reviewer, reason: '扣分无图上证据（P2 作废）' })
      continue
    }
    let total = 0
    let weightSum = 0
    for (const dim of G2_DIMENSIONS) {
      const value = Number(scores[dim])
      if (!Number.isFinite(value) || value < 1 || value > 5) continue
      total += value * G2_WEIGHTS[dim]
      weightSum += G2_WEIGHTS[dim]
    }
    if (weightSum === 0) {
      invalidated.push({ candidateId: card.candidateId, reviewer: card.reviewer, reason: '无有效 1–5 分维度' })
      continue
    }
    const average = Number((total / weightSum).toFixed(2))
    validated.push({
      candidateId: card.candidateId,
      reviewer: card.reviewer,
      total: average,
      conclusion: card.conclusion ?? (average >= 4 ? 'recommend' : average >= 3 ? 'revise' : 'reject'),
      evidence,
    })
  }
  const ranked = [...validated].sort((a, b) => b.total - a.total).map((item, index) => ({ ...item, rank: index + 1 }))
  return { ranked, invalidated, rule: '每条扣分必须带图上证据；无证据的分数聚合时作废（P2）' }
}

/**
 * 版本号规则（§9）：V1.0 首轮 → V1.1 局部修改 → V2.0 方向重做。
 */
export function versionNext(version = 'V1.0', changeType = 'local') {
  const match = /^V(\d+)\.(\d+)$/.exec(String(version).trim())
  if (!match) throw new Error(`非法版本号：${version}（应为 V<major>.<minor>）`)
  let major = Number(match[1])
  let minor = Number(match[2])
  if (changeType === 'local') {
    minor += 1
  } else if (changeType === 'direction') {
    major += 1
    minor = 0
  } else {
    throw new Error(`未知变更类型：${changeType}（应为 local / direction）`)
  }
  return `V${major}.${minor}`
}

/**
 * FR-8.5 / AC-11：修改 ≤2 轮含；第 3 轮起不自动继续。
 */
export function checkRevisionRound(round, maxRounds = 2) {
  const current = Number(round) || 0
  if (current <= maxRounds) {
    return { allow: true, round: current, maxRounds, remaining: maxRounds - current }
  }
  return {
    allow: false,
    round: current,
    maxRounds,
    reason: '已达修改轮次上限，不自动继续',
    options: ['确认追加轮次', '调整范围', '重新发起项目'],
  }
}

/**
 * FR-6.6：内部自动返工 ≤2 轮；第 3 轮只做已知问题清单下的有限修补。
 */
export function checkAutoReworkRound(round, maxRounds = 2) {
  const current = Number(round) || 0
  if (current <= maxRounds) return { allow: true, mode: 'full-rework', round: current, maxRounds }
  return {
    allow: true,
    mode: 'limited-known-issues-only',
    round: current,
    maxRounds,
    note: '第 3 轮起只做已知问题清单下的有限修补；仍不过如实标注进入成果',
  }
}

/**
 * §10.4 预算硬截断：达到上限必须停止并提示。
 */
export function budgetCheck(usage = {}, config = {}) {
  const limits = {
    images: config.maxImages ?? 24,
    subagents: config.maxSubagents ?? 60,
    totalReworkRounds: config.maxTotalReworkRounds ?? 4,
  }
  const reasons = []
  for (const [key, limit] of Object.entries(limits)) {
    if (Number(usage[key] ?? 0) >= limit) {
      reasons.push(`预算已达上限：${key} = ${usage[key]} / ${limit}`)
    }
  }
  return { ok: reasons.length === 0, reasons, limits }
}

/**
 * 确定性相似度检查（§10.2 similarity_check）：
 * 用于竞品同质化与「不可照搬」清单命中检查，不交给模型打分。
 */
export function similarityCheck(textA = '', textB = '', { doNotCopy = [] } = {}) {
  const tokenize = (text) => String(text).toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, ' ')
    .split(' ')
    .filter((t) => t.length > 1)
  const setA = new Set(tokenize(textA))
  const setB = new Set(tokenize(textB))
  const intersection = [...setA].filter((t) => setB.has(t))
  const union = new Set([...setA, ...setB])
  const jaccard = union.size ? Number((intersection.length / union.size).toFixed(4)) : 0
  const hits = doNotCopy.filter((phrase) => {
    const p = String(phrase).trim().toLowerCase()
    return p.length > 0 && (String(textA).toLowerCase().includes(p) || String(textB).toLowerCase().includes(p))
  })
  return { score: jaccard, sharedTokens: intersection, doNotCopyHits: hits, ok: hits.length === 0 }
}
