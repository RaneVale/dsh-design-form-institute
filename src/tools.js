/**
 * 注册 §10.2 Tools：确定性规则工具 + 可替换 provider 适配器。
 *
 * 命名统一 pd_ 前缀，避免与 DSH 内置工具冲突。
 * ask_user_question 由 DSH 核心提供，这里只生成合规题单（pd_gate_questions）。
 */
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { createProviders } from './providers.js'
import { pickImageModel } from './settings.js'
import {
  decideScope, planGateAQuestions, checkReviewCompleteness, checkOrthogonality,
  checkDirectionPortfolio, evaluateG1, aggregateG2, versionNext,
  checkRevisionRound, checkAutoReworkRound, budgetCheck, similarityCheck,
} from './rules.js'

function tool(spec) {
  return {
    ...spec,
    output: {
      schema: spec.output?.schema ?? { type: 'object', additionalProperties: true },
      render: spec.output?.render ?? ((_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }]),
    },
  }
}

function mdList(items = []) {
  return items.length ? items.map((i) => `- ${typeof i === 'string' ? i : JSON.stringify(i)}`).join('\n') : '- 无依据，属假设'
}

function renderReviewCard(review, completeness) {
  return `# 01 项目审视卡\n\n` +
    `## 五项逐项结论\n` +
    `- 产品定位：${completeness.conclusions.productType}\n` +
    `- 现有产品基准：${completeness.conclusions.existingProduct}\n` +
    `- 竞品谱系与要避开的同质化特征：${Array.isArray(completeness.conclusions.competitors) ? completeness.conclusions.competitors.join('；') : completeness.conclusions.competitors}\n` +
    `- 风格意向与 DNA 来源/置信度：${completeness.conclusions.styleIntent}\n` +
    `- 新产品要素清单：${Array.isArray(completeness.conclusions.newFeatures) ? completeness.conclusions.newFeatures.map((f) => `${f.name || f.id}[${f.type}|造型驱动=${f.shapeDriven}]`).join('；') : completeness.conclusions.newFeatures}\n` +
    `- 改造范围建议：${completeness.conclusions.scopeRecommendation}\n\n` +
    `## 范围判定依据\n${review.scopeRationale || '无依据，属假设'}\n\n` +
    `## 冲突与待确认\n${mdList(review.conflicts)}\n` +
    `## 可迁移 / 不可照搬\n` +
    `- 可迁移：${mdList(review.transferable)}\n` +
    `- 不可照搬：${mdList(review.doNotCopy)}\n`
}

export function registerTools(ctx, config, store, deps = {}) {
  /** 按「指定模型 → 默认喜好 → 优先级」选出本次生图模型；未配置时返回 null */
  const resolveImage = ({ modelId } = {}) => {
    const settings = deps.settingsStore ? deps.settingsStore.load() : { preferences: {}, imageModels: [] }
    return pickImageModel(config, settings, modelId ?? '')
  }
  const providers = deps.providers ?? createProviders(config, process.env, { resolveImage })
  const disposers = []

  function register(spec) {
    const dispose = ctx.tools.register(tool(spec))
    if (typeof dispose === 'function') disposers.push(dispose)
  }

  // S0 项目卡
  register({
    name: 'pd_project_init',
    description: 'S0 项目发布：建立 §9 目录结构并写入 00_项目卡.md（只出新文件，绝不覆盖已有文件）。',
    parameters: {
      type: 'object',
      properties: {
        project: { type: 'string', description: '项目名' },
        name: { type: 'string', description: '产品名称/类型' },
        productType: { type: 'string', description: '产品类型' },
        form: { type: 'string', description: '产品形态：手持/台式/穿戴/家居/车载/其他' },
        intent: { type: 'string', description: '意向风格词或意向说明' },
        existingProduct: { type: 'string', description: '现有产品描述' },
        competitors: { type: 'array', items: { type: 'string' } },
        hardConstraints: { type: 'array', items: { type: 'string' } },
      },
      required: ['project', 'name', 'productType', 'form'],
    },
    async execute(args) {
      const dir = store.ensureProject(args.project)
      const content = `# 00 项目卡\n\n- 项目名：${args.project}\n- 产品名称/类型：${args.name}\n- 产品形态：${args.form}\n- 意向：${args.intent || '未提供'}\n- 现有产品：${args.existingProduct || '未提供'}\n- 竞品：${(args.competitors || []).join('、') || '未提供'}\n- 硬约束：${(args.hardConstraints || []).join('、') || '未提供'}\n`
      const written = store.safeWrite(args.project, '00_项目卡.md', content)
      store.writeState(args.project, 'brief', {
        project: args.project, name: args.name, productType: args.productType, form: args.form,
        intent: args.intent || '', existingProduct: args.existingProduct || '',
        competitors: args.competitors || [], hardConstraints: args.hardConstraints || [],
      })
      return { ok: true, dir, written, note: '若 00_项目卡.md 已存在则返回 FILE_EXISTS，不覆盖用户源文件' }
    },
  })

  // S1 审视卡
  register({
    name: 'pd_review_card',
    description: 'S1 项目审视：校验五项逐项结论并写入 01_项目审视卡.md。',
    parameters: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        review: { type: 'object', description: 'ProjectReview 结构（见 schemas/project-review.schema.json）' },
      },
      required: ['project', 'review'],
    },
    async execute(args) {
      const completeness = checkReviewCompleteness(args.review)
      const written = store.safeWrite(args.project, '01_项目审视卡.md', renderReviewCard(args.review, completeness))
      store.writeState(args.project, 'review', args.review)
      return { ok: true, completeness, written }
    },
  })

  // S1 范围判定
  register({
    name: 'pd_scope_decide',
    description: 'S1/S2 确定性改造范围判定（A 升级 / B 推倒重来 / C 两者都要）与冲突清单。',
    parameters: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        existingProduct: { type: 'boolean' },
        newFeatures: { type: 'array', items: { type: 'object' } },
        intent: { type: ['string', 'object'] },
        userScope: { type: 'string', enum: ['A', 'B', 'C'] },
      },
      required: ['project'],
    },
    async execute(args) {
      const result = decideScope(args)
      store.writeState(args.project, 'scope', result)
      return { ok: true, ...result }
    },
  })

  // 三道门提问规划（只由根 agent 调用 ask_user_question）
  register({
    name: 'pd_gate_questions',
    description: '生成门 A/B/C 的合规提问参数（≤3 题、带 id/选项/推荐项）；由根 agent 转交内置 ask_user_question，子代理禁止提问。',
    parameters: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        gate: { type: 'string', enum: ['A', 'B', 'C'] },
        hasIntentImage: { type: 'boolean' },
        conflicts: { type: 'array', items: { type: 'object' } },
        briefFields: { type: 'array', items: { type: 'object' } },
        directions: { type: 'array', items: { type: 'object' } },
      },
      required: ['project', 'gate'],
    },
    async execute(args) {
      let result
      if (args.gate === 'A') {
        result = planGateAQuestions({
          conflicts: args.conflicts ?? [],
          briefFields: args.briefFields ?? [],
          hasIntentImage: Boolean(args.hasIntentImage),
          maxQuestions: config.maxGateAQuestions,
        })
      } else if (args.gate === 'B') {
        const directions = args.directions ?? []
        result = {
          mode: 'select-direction',
          questionCount: 1,
          questions: [{
            id: 'gate-b-direction',
            header: '方向决议',
            question: '请选择进入效果图阶段的方向（可全要或否决，选方向不算提问）',
            options: [
              ...directions.map((d, i) => ({ label: `${i + 1}. ${d.id} ${d.positioning || ''}`.trim() })),
              { label: '全要' }, { label: '全部否决（回到 S4 重做）' },
            ],
          }],
        }
      } else {
        result = {
          mode: 'gate-c-decision',
          questionCount: 1,
          questions: [{
            id: 'gate-c-decision',
            header: '方案评审',
            question: '请对当前方案给出门 C 决议',
            options: [
              { label: '通过（定稿交付）(Recommended)' },
              { label: '改这里（局部修改 V1.1）' },
              { label: '重做（方向级 V2.0，回 S4）' },
            ],
          }],
        }
      }
      return { ok: true, gate: args.gate, askUserQuestionArgs: { questions: result.questions }, ...result }
    },
  })

  // 门禁决议留痕
  register({
    name: 'pd_record_decision',
    description: '记录门 A/B/C 决议（签署人、时间、决议、依据）至 11_项目纪要.md 与 state/decisions.json。',
    parameters: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        gate: { type: 'string', enum: ['A', 'B', 'C'] },
        decision: { type: 'string' },
        signer: { type: 'string' },
        detail: { type: 'string' },
        resolution: { type: 'string' },
      },
      required: ['project', 'gate', 'decision'],
    },
    async execute(args) {
      const saved = store.recordDecision(args.project, args)
      return { ok: true, ...saved }
    },
  })

  // S3 风格 DNA
  register({
    name: 'pd_style_dna',
    description: 'S3 风格定位：写入 03_风格定位_DNA.md 与 state/style.json（含可迁移/不可照搬清单与品类假设卡）。',
    parameters: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        dna: { type: 'object' },
        cmfDirections: { type: 'array', items: { type: 'object' } },
        categoryBaseline: { type: 'object' },
        research: { type: 'array', items: { type: 'object' } },
      },
      required: ['project', 'dna'],
    },
    async execute(args) {
      const dna = args.dna
      const content = `# 03 风格定位 DNA\n\n` +
        `| 层 | 定义 |\n|---|---|\n` +
        `| 整体风格 | ${dna.overall || '无依据，属假设'} |\n` +
        `| 体量比例 | ${dna.volume || '无依据，属假设'} |\n` +
        `| 线条性格 | ${dna.lineCharacter || '无依据，属假设'} |\n` +
        `| 曲面转折 | ${dna.surface || '无依据，属假设'} |\n` +
        `| 细节语汇 | ${dna.detailVocab || '无依据，属假设'} |\n` +
        `| CMF 情绪 | ${dna.cmfMood || '无依据，属假设'} |\n\n` +
        `## 可迁移\n${mdList(dna.transferable)}\n\n` +
        `## 不可照搬（生成硬约束 / IP 底线）\n${mdList(dna.doNotCopy)}\n\n` +
        `## CMF 方向\n${mdList(args.cmfDirections)}\n\n` +
        `## 品类假设卡（须确认后生效）\n${args.categoryBaseline ? JSON.stringify(args.categoryBaseline, null, 2) : '无依据，属假设'}\n\n` +
        `## 调研来源\n${mdList((args.research ?? []).map((r) => `${r.title || ''} ${r.url || ''}`))}\n`
      const written = store.safeWrite(args.project, '03_风格定位_DNA.md', content)
      store.writeState(args.project, 'style', {
        dna, cmfDirections: args.cmfDirections ?? [], categoryBaseline: args.categoryBaseline ?? {}, research: args.research ?? [],
      })
      return { ok: true, written }
    },
  })

  // S4 正交检查
  register({
    name: 'pd_direction_check',
    description: 'S4 方向发散校验：正交规则（≥2 轴不同）、范围 B/C 保守+先锋配置检查。',
    parameters: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        scope: { type: 'string', enum: ['A', 'B', 'C'] },
        directions: { type: 'array', items: { type: 'object' } },
      },
      required: ['project', 'directions'],
    },
    async execute(args) {
      const orthogonality = checkOrthogonality(args.directions)
      const portfolio = checkDirectionPortfolio(args.directions, args.scope || 'B')
      store.writeState(args.project, 'directions', { scope: args.scope, directions: args.directions, orthogonality, portfolio })
      return { ok: orthogonality.ok && portfolio.ok, orthogonality, portfolio, rebuildRequired: !(orthogonality.ok && portfolio.ok) }
    },
  })

  // S6 双门评审聚合
  register({
    name: 'pd_scorecard_aggregate',
    description: 'S6 落地门 G1 硬否决 + 审美门 G2 证据必需加权聚合与排序（P2 无证据扣分作废）。',
    parameters: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        g1Cards: { type: 'array', items: { type: 'object' } },
        g2Cards: { type: 'array', items: { type: 'object' } },
        context: { type: 'object' },
      },
      required: ['project'],
    },
    async execute(args) {
      const context = args.context ?? {}
      const g1 = (args.g1Cards ?? []).map((card) => evaluateG1(card, context))
      const g2 = aggregateG2(args.g2Cards ?? [])
      const red = g1.filter((c) => c.verdict === 'red')
      store.writeState(args.project, 'reviews', { g1, g2 })
      return {
        ok: true,
        g1,
        g2,
        needsRework: red.length > 0,
        redCandidateIds: red.map((c) => c.candidateId),
        rule: 'G1 红自动出修补单并返工（≤2 轮）；G2 无证据扣分聚合时作废',
      }
    },
  })

  // 版本号
  register({
    name: 'pd_version_next',
    description: '确定性版本号推进：V1.0 首轮 → local=V1.1 局部修改 / direction=V2.0 方向重做。',
    parameters: {
      type: 'object',
      properties: {
        version: { type: 'string' },
        changeType: { type: 'string', enum: ['local', 'direction'] },
      },
      required: ['version', 'changeType'],
    },
    async execute(args) {
      return { ok: true, from: args.version, to: versionNext(args.version, args.changeType) }
    },
  })

  // 轮次与预算
  register({
    name: 'pd_revision_round',
    description: 'S6/S8 轮次守卫：自动返工 ≤2 轮；门 C 修改 ≤2 轮含，第 3 轮起不自动继续。',
    parameters: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        kind: { type: 'string', enum: ['revision', 'autoRework'] },
        round: { type: 'integer' },
      },
      required: ['project', 'kind'],
    },
    async execute(args) {
      const budget = store.getBudget(args.project)
      const round = args.round ?? (args.kind === 'revision' ? budget.revisionRounds + 1 : budget.autoReworkRounds + 1)
      const result = args.kind === 'revision'
        ? checkRevisionRound(round, config.maxRevisionRounds)
        : checkAutoReworkRound(round, config.maxAutoReworkRounds)
      if (result.allow) {
        store.consumeBudget(args.project, args.kind === 'revision' ? 'revisionRounds' : 'autoReworkRounds')
        store.consumeBudget(args.project, 'totalReworkRounds')
      }
      return { ok: true, ...result }
    },
  })

  register({
    name: 'pd_budget_status',
    description: '查询生成张数 / 子代理数 / 返工轮次的预算使用与硬上限状态。',
    parameters: { type: 'object', properties: { project: { type: 'string' } }, required: ['project'] },
    async execute(args) {
      const usage = store.getBudget(args.project)
      return { ok: true, usage, ...budgetCheck(usage, config) }
    },
  })

  // 相似度
  register({
    name: 'pd_similarity_check',
    description: '确定性相似度与「不可照搬」清单命中检查（IP 合规底线、竞品同质化）。',
    parameters: {
      type: 'object',
      properties: {
        textA: { type: 'string' },
        textB: { type: 'string' },
        doNotCopy: { type: 'array', items: { type: 'string' } },
      },
      required: ['textA', 'textB'],
    },
    async execute(args) {
      return { ok: true, ...similarityCheck(args.textA, args.textB, { doNotCopy: args.doNotCopy ?? [] }) }
    },
  })

  // 可替换 provider 工具
  register({
    name: 'pd_image_generate',
    description: 'S5 效果图生成（支持选择生图来源：造形研究院自带 API 或已安装插件的生图工具，按工作台设置的来源优先级调度）；图片落在当前工作区项目目录 05_效果图/ 内；若母文件夹可用，会复制一份到素材库备份（工作区与素材库是两个独立文件夹，个别文件会重复）；预算硬上限保护，未配置时诚实返回 SOURCE_NOT_CONFIGURED。',
    parameters: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        prompt: { type: 'string' },
        outputPath: { type: 'string', description: '相对项目目录的输出路径，例如 05_效果图/Aurora_L1.png' },
        directionId: { type: 'string' },
        strength: { type: 'string', enum: ['L1', 'L2', 'L3'] },
        seed: { type: ['string', 'number'] },
        size: { type: 'string' },
        aspect: { type: 'string', description: '画面比例：1:1 / 4:3 / 3:4 / 16:9 / 9:16' },
        resolution: { type: 'string', description: '分辨率档位：1K / 2K' },
        negativePrompt: { type: 'string', description: '负向提示词（不想出现的元素）' },
        modelId: { type: 'string', description: '指定生图模型（工作台设置里的内置模型 id）；使用插件来源时由插件自身决定' },
        sourceId: { type: 'string', description: '指定生图来源（工作台设置 → 生图来源里的来源 id）；留空则按默认来源与优先级' },
      },
      required: ['project', 'prompt', 'outputPath'],
    },
    async execute(args) {
      const budget = store.getBudget(args.project)
      const guard = budgetCheck(budget, config)
      if (!guard.ok) return { ok: false, error: 'BUDGET_EXCEEDED', reasons: guard.reasons }
      const projectDir = store.ensureProject(args.project)
      const relOut = typeof args.outputPath === 'string' ? args.outputPath.trim() : ''
      if (!relOut) return { ok: false, error: 'INVALID_OUTPUT_PATH', message: 'outputPath 必填（相对项目目录的路径）' }
      if (relOut.includes('\0')) return { ok: false, error: 'INVALID_OUTPUT_PATH', message: 'outputPath 包含非法字符' }
      const absOut = resolve(projectDir, relOut)
      const inside = absOut.startsWith(resolve(projectDir) + sep)
      if (!inside) return { ok: false, error: 'INVALID_OUTPUT_PATH', message: 'outputPath 必须位于项目目录内的具体文件' }

      const settings = deps.settingsStore ? deps.settingsStore.load() : { preferences: {} }
      const prefs = settings.preferences ?? {}
      const negativePrompt = typeof args.negativePrompt === 'string' ? args.negativePrompt : (prefs.negativePrompt ?? '')
      const aspect = args.aspect ?? prefs.aspect
      const resolution = args.resolution ?? prefs.resolution
      const router = deps.imageRouter
      const generate = router && typeof router.generate === 'function'
        ? (req) => router.generate(req)
        : (req) => providers.imageGenerate(req)
      const result = await generate({
        ...args,
        outputPath: absOut,
        negativePrompt,
        aspect,
        resolution,
      })
      if (!result.ok) return result

      store.consumeBudget(args.project, 'images')

      // 对话 / 工作流产物：落在当前工作区项目目录；母文件夹可用时复制一份到素材库
      // library/chat/<项目名>/...（素材库与工作区相互独立，允许个别文件重复）
      const backups = []
      let backupStatus = 'ready'
      let backupMessage = ''
      if (deps.library && Array.isArray(result.images)) {
        const info = typeof deps.library.resolve === 'function' ? deps.library.resolve() : { ok: true, status: 'ready', library: deps.library, message: '' }
        if (!info.ok) {
          backupStatus = info.status
          backupMessage = `${info.message}；本次图片已保存到工作区项目目录，未复制到素材库`
        } else {
          const projectFolder = basename(projectDir)
          for (const img of result.images) {
            if (!img.saved || !img.outputPath) continue
            try {
              const rel = relative(projectDir, img.outputPath)
              // 插件来源可能返回项目目录外的文件路径；拒绝越界，避免备份写到母文件夹的非预期位置
              if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) continue
              const entry = info.library.addAsset({
                absFile: img.outputPath,
                copyTo: join(info.library.assetsRoot, 'chat', projectFolder, dirname(rel)),
                source: 'chat',
                group: projectFolder,
                project: args.project,
                prompt: args.prompt,
                negativePrompt,
                model: result.model ?? '',
                provider: result.provider ?? '',
                aspect: aspect ?? '',
                resolution: resolution ?? '',
                seed: args.seed ?? null,
                note: '造形研究院模式对话产出，复制一份备份到素材库（与工作区文件重复）',
              })
              backups.push(entry)
            } catch { /* 单张备份失败不影响生成结果 */ }
          }
        }
      }
      return { ...result, projectDir, backups, backupStatus, backupMessage }
    },
  })

  register({
    name: 'pd_vlm_analyze',
    description: 'S6 评审官看图（可替换 VLM provider）；仅收盲评上下文，禁止透传生成提示词（P1）。',
    parameters: {
      type: 'object',
      properties: {
        imagePaths: { type: 'array', items: { type: 'string' } },
        prompt: { type: 'string' },
        blindContext: { type: 'object' },
      },
      required: ['imagePaths', 'prompt'],
    },
    async execute(args) {
      return providers.vlmAnalyze(args)
    },
  })

  register({
    name: 'pd_web_research',
    description: 'S3 调研（可替换检索 provider）；仅返回带 URL 的真实来源，无 provider 时不得编造。',
    parameters: {
      type: 'object',
      properties: { query: { type: 'string' }, maxSources: { type: 'integer' } },
      required: ['query'],
    },
    async execute(args) {
      return providers.webResearch(args)
    },
  })

  // S9 定稿交付
  register({
    name: 'pd_export_proposal',
    description: 'S9 定稿交付：从既有状态生成 09_定稿提案包 与 10_交接说明（只出新文件，绝不覆盖）。',
    parameters: {
      type: 'object',
      properties: { project: { type: 'string' }, version: { type: 'string' } },
      required: ['project'],
    },
    async execute(args) {
      const brief = store.readState(args.project, 'brief', {})
      const style = store.readState(args.project, 'style', {})
      const reviews = store.readState(args.project, 'reviews', {})
      const decisions = store.readState(args.project, 'decisions', { gates: [] })
      const version = args.version || 'V1.0'
      const assumptions = decisions.gates.filter((g) => /假设|未确认|未验证/.test(JSON.stringify(g)))
      const proposal = `# 定稿提案（对外版） ${version}\n\n` +
        `## 项目\n${brief.name || args.project} / ${brief.form || '形态待确认'}\n\n` +
        `## 设计说明\n- 风格 DNA：${JSON.stringify(style.dna ?? {}, null, 2)}\n` +
        `- 不可照搬清单：${mdList(style.dna?.doNotCopy)}\n\n` +
        `## 评审结论与排序\n${JSON.stringify(reviews.g2?.ranked ?? [], null, 2)}\n\n` +
        `## 基于假设 / 未验证\n${assumptions.length ? mdList(assumptions.map((a) => `${a.gate}: ${a.resolution}`)) : '- 无'}\n`
      const handoff = `# 10 交接说明（对外）\n\n` +
        `> 本成果为产品设计提案，需结构/工艺复核；不含结构工程、手板打样、模具开发与量产验证。\n\n` +
        `## 结构可行性点\n${JSON.stringify(reviews.g1 ?? [], null, 2)}\n\n` +
        `## 待验证项\n${assumptions.length ? mdList(assumptions.map((a) => `${a.gate}: ${a.resolution}`)) : '- 见评审报告未验证清单'}\n\n` +
        `## 建议手板项\n- 关键造型与装配界面，建议结构/工艺复核后再打样。\n`
      const files = [
        store.safeWrite(args.project, `09_定稿提案包/定稿提案_${version}.md`, proposal),
        store.safeWrite(args.project, '10_交接说明.md', handoff),
      ]
      return { ok: true, version, files, note: '已存在的文件返回 FILE_EXISTS，不覆盖源文件' }
    },
  })

  return disposers
}
