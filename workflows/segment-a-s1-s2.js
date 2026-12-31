/**
 * 工作流段 A：S1 项目审视 + S2 简报预填（门 A 之前）。
 *
 * 用法：作为根 agent 驱动 S1/S2 子代理的参考脚本（DSH 0.4 已移除 `workflow` 工具），args 传入项目卡 JSON。
 * 工作流不发起人机交互：本段结束即返回审视卡与预填简报，由根 agent 调
 * pd_gate_questions(gate=A) + ask_user_question + pd_record_decision(gate=A)。
 */
export const meta = {
  name: 'pd-segment-a-review-brief',
  description: 'S1 项目审视与 S2 预填简报卡，输出五項审视结论、新产品要素清单与范围建议',
  whenToUse: 'S0 项目发布后、门 A 之前',
  phases: [{ title: 'S1 项目审视' }, { title: 'S2 预填简报' }],
}

export const script = String.raw`
async function main(args) {
  phase('S1 项目审视');
  const review = await agent(
    '你是产品设计项目审视师。按 skill project-review 与项目卡逐项产出五项结论（产品类型/现有产品基准/竞品谱系与要避开的同质化特征/风格意向与置信度/新产品要素清单/改造范围建议 A|B|C 与依据），无据标「无依据，属假设」。只输出 JSON，不提问。\n项目卡：' + JSON.stringify(args.projectCard),
    {
      label: 'S1 项目审视师',
      schema: {
        type: 'object',
        properties: {
          productType: { type: 'string' },
          existingProduct: { type: 'string' },
          competitors: { type: 'array', items: { type: 'string' } },
          styleDnaSource: { type: 'string' },
          newFeatures: { type: 'array', items: { type: 'object' } },
          scopeRecommendation: { type: 'string', enum: ['A', 'B', 'C'] },
          scopeRationale: { type: 'string' },
          conflicts: { type: 'array', items: { type: 'object' } },
        },
        required: ['productType', 'scopeRecommendation', 'scopeRationale'],
      },
    }
  );
  if (!review) throw new Error('S1审视子代理未完成，禁止当作成功');

  phase('S2 预填简报');
  const brief = await agent(
    '你是设计简报师。按来源优先级（用户直给>意向图>现产品/竞品>调研>假设）预填 BriefField，输出字段表与冲突清单。不提问，未确认字段标 confirmed:false。\n审视结论：' + JSON.stringify(review),
    {
      label: 'S2 简报师',
      schema: {
        type: 'object',
        properties: {
          fields: { type: 'array', items: { type: 'object' } },
          conflicts: { type: 'array', items: { type: 'object' } },
          assumptions: { type: 'array', items: { type: 'string' } },
        },
        required: ['fields', 'conflicts'],
      },
    }
  );
  if (!brief) throw new Error('S2简报子代理未完成，禁止当作成功');

  return { review, brief, nextGate: 'A' };
}
return main(args);
`
