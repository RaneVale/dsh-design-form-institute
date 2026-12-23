/**
 * 工作流段 D：S8 修改返工 + S9 定稿交付与归档。
 * args 需包含门 C 决议（local / direction / pass）与当前版本。
 * 轮次上限由 pd_revision_round 确定性判定；第 3 轮起不自动继续。
 */
export const meta = {
  name: 'pd-segment-d-revision-delivery',
  description: 'S8 根据门 C 修改单出 V1.1/V2.0 并增量复审，S9 定稿交付与归档',
  whenToUse: '门 C 选择「改这里」或「重做」后，或通过后定稿交付',
  phases: [{ title: 'S8 修改返工' }, { title: 'S8 增量复审' }, { title: 'S9 定稿交付' }],
}

export const script = String.raw`
async function main(args) {
  const decision = args.gateCDecision || 'pass';
  if (decision === 'pass') {
    phase('S9 定稿交付');
    return { decision, deliverables: args.deliverables || [], signoffRequired: true };
  }
  phase('S8 修改返工');
  const revision = await agent(
    '你是主设计师。按 skill revision-order 与修改单执行修改：局部=V1.1，方向级=V2.0（回 S4）。输出修改对照说明（改了什么/为什么/影响）。只输出 JSON，不提问。\n修改单：' + JSON.stringify(args.revisionOrders),
    {
      label: 'S8 修改执行',
      schema: {
        type: 'object',
        properties: {
          version: { type: 'string' },
          changeType: { type: 'string', enum: ['local', 'direction'] },
          changed: { type: 'array', items: { type: 'string' } },
          why: { type: 'string' },
          impact: { type: 'string' },
        },
        required: ['version', 'changeType', 'changed'],
      },
    }
  );
  if (!revision) throw new Error('S8修改子代理未完成，禁止当作成功');

  phase('S8 增量复审');
  // P4：复审官不得为原评审官一人放行；上下文仅含改动与证据
  const recheck = await agent(
    '你是增量复审官（必须与原评审官不同）。仅核验变更点与受影响维度，每条扣分带图上证据；未验证给黄灯。只输出 JSON。\n修改对照：' + JSON.stringify(revision),
    {
      label: 'S8 增量复审官',
      schema: {
        type: 'object',
        properties: {
          verdict: { type: 'string', enum: ['red', 'yellow', 'green'] },
          issues: { type: 'array', items: { type: 'object' } },
          evidence: { type: 'array', items: { type: 'string' } },
        },
        required: ['verdict', 'issues', 'evidence'],
      },
    }
  );
  if (!recheck) throw new Error('S8复审子代理未完成，禁止当作成功');

  return { decision, revision, recheck, nextGate: 'C', signoffRequired: false };
}
return main(args);
`
