/**
 * 工作流段 C：S5 效果图矩阵 + S6 双门盲评与自动返工（门 C 之前）。
 * args 需包含门 B 选定方向与范围、DNA、brief v1；不发起人机交互。
 * 子代理失败或 G1 红则由主流程显式失败/修补，绝不静默当成功。
 */
export const meta = {
  name: 'pd-segment-c-render-review',
  description: 'S5 效果图矩阵与 S6 落地门+审美门双盲评、自动返工',
  whenToUse: '门 B 选定方向后、门 C 之前',
  phases: [{ title: 'S5 效果图' }, { title: 'S6 内部评审' }, { title: 'S6 自动返工' }],
}

export const script = String.raw`
async function main(args) {
  const selected = args.selectedDirections || [];
  const strengths = ['L1', 'L2'];
  phase('S5 效果图');
  const cards = await parallel(
    selected.flatMap((d) => strengths.map((s) => () => agent(
      '你是造型生成师。按 skill sketch-prompt 为方向 ' + d.id + ' 强度 ' + s + ' 输出方案卡：定位、变换轴、CMF、成本/工艺假设、风险、强度徽章、造型驱动要素可见性与固定种子。只输出 JSON，不提问。\n方向：' + JSON.stringify(d),
      {
        label: 'S5-' + d.id + '-' + s,
        schema: {
          type: 'object',
          properties: {
            id: { type: 'string' }, directionId: { type: 'string' },
            strength: { type: 'string', enum: ['L1', 'L2', 'L3'] },
            brief: { type: 'string' }, transformAxes: { type: 'array', items: { type: 'string' } },
            cmf: { type: 'string' }, costCraftAssumptions: { type: 'array', items: { type: 'string' } },
            risks: { type: 'array', items: { type: 'string' } },
            presentFeatureIds: { type: 'array', items: { type: 'string' } },
            seed: { type: 'string' }, version: { type: 'string' },
          },
          required: ['id', 'directionId', 'strength', 'presentFeatureIds'],
        },
      }
    )))
  );
  if (cards.some((c) => !c)) throw new Error('S5存在未完成的子代理，禁止当作成功');

  phase('S6 内部评审');
  // G1/G2 并行盲评；评审上下文仅含图+定位+约束+强度档，不含生成提示词（P1）
  const [g1Results, g2Results] = await parallel([
    () => parallel(cards.map((c) => () => agent(
      '你是落地评审官。按 skill dfm-checklist 对方案做六域红黄绿盲评（结构/工艺/成本/法规/人因/IP），每条扣分带图上证据，未验证给黄灯。只输出 JSON。\n方案卡：' + JSON.stringify(c),
      {
        label: 'G1-' + c.id,
        schema: {
          type: 'object',
          properties: {
            candidateId: { type: 'string' }, reviewer: { type: 'string' },
            scores: { type: 'object' }, verdict: { type: 'string', enum: ['red', 'yellow', 'green'] },
            issues: { type: 'array', items: { type: 'object' } },
            evidence: { type: 'array', items: { type: 'string' } },
          },
          required: ['candidateId', 'verdict', 'issues', 'evidence'],
        },
      }
    ))),
    () => parallel(cards.map((c) => () => agent(
      '你是审美评审官。按 skill aesthetics-rubric 做 1-5 分盲评，每条扣分带图上证据；输出排序与结论(recommend/revise/reject)。只输出 JSON。\n方案卡：' + JSON.stringify(c),
      {
        label: 'G2-' + c.id,
        schema: {
          type: 'object',
          properties: {
            candidateId: { type: 'string' }, reviewer: { type: 'string' },
            scores: { type: 'object' }, conclusion: { type: 'string' },
            evidence: { type: 'array', items: { type: 'string' } },
          },
          required: ['candidateId', 'scores', 'evidence'],
        },
      }
    ))),
  ]);
  if (g1Results.some((r) => !r) || g2Results.some((r) => !r)) {
    throw new Error('S6评审子代理未完成，禁止当作成功');
  }
  const reds = g1Results.filter((r) => r.verdict === 'red');
  if (reds.length) {
    phase('S6 自动返工');
    log('发现红灯方案 ' + reds.map((r) => r.candidateId).join(',') + '：生成修补单并返工（≤2 轮），发起人只看到「改了什么」');
  }
  return { cards, g1: g1Results, g2: g2Results, needsRework: reds.length > 0, nextGate: 'C' };
}
return main(args);
`
