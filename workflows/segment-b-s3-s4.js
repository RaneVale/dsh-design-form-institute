/**
 * 工作流段 B：S3 风格定位 + S4 方向发散（门 B 之前）。
 * args 需包含门 A 冻结后的 brief v1 与 scope。
 */
export const meta = {
  name: 'pd-segment-b-style-directions',
  description: 'S3 风格 DNA 定位与 S4 按范围分支产出正交方向草图',
  whenToUse: '门 A 确认后、门 B 之前',
  phases: [{ title: 'S3 风格定位' }, { title: 'S4 方向发散' }],
}

export const script = String.raw`
async function main(args) {
  const scope = args.scope || 'A';
  phase('S3 风格定位');
  const [dna, baseline] = await parallel([
    () => agent(
      '你是风格解构师。按 skill style-dna-schema 输出风格 DNA 六层（overall/volume/lineCharacter/surface/detailVocab/cmfMood）、可迁移清单、不可照搬清单（IP 合规底线）与 CMF 方向 2-3 套。调研必须带来源 URL，无来源降级为假设。只输出 JSON，不提问。\n简报：' + JSON.stringify(args.brief),
      {
        label: 'S3 风格解构师',
        schema: {
          type: 'object',
          properties: {
            overall: { type: 'string' }, volume: { type: 'string' },
            lineCharacter: { type: 'string' }, surface: { type: 'string' },
            detailVocab: { type: 'string' }, cmfMood: { type: 'string' },
            transferable: { type: 'array', items: { type: 'string' } },
            doNotCopy: { type: 'array', items: { type: 'string' } },
            cmfDirections: { type: 'array', items: { type: 'object' } },
          },
          required: ['overall', 'doNotCopy'],
        },
      }
    ),
    () => agent(
      '你是品类假设师。按简报输出品类假设卡（功能/结构/法规/人因/成本结构），未验证项写黄灯与未验证说明。只输出 JSON。\n简报：' + JSON.stringify(args.brief),
      {
        label: 'S3 品类假设师',
        schema: {
          type: 'object',
          properties: {
            functions: { type: 'array', items: { type: 'string' } },
            structure: { type: 'array', items: { type: 'string' } },
            regulatory: { type: 'array', items: { type: 'string' } },
            humanFactors: { type: 'array', items: { type: 'string' } },
            costStructure: { type: 'array', items: { type: 'string' } },
            unverified: { type: 'array', items: { type: 'string' } },
          },
          required: ['functions', 'unverified'],
        },
      }
    ),
  ]);
  if (!dna || !baseline) throw new Error('S3子代理未完成，禁止当作成功');

  phase('S4 方向发散');
  const count = scope === 'A' ? 2 : 3;
  const directions = await parallel(
    Array.from({ length: count }, (_, i) => () => agent(
      '你是草图师。按 skill sketch-prompt 与范围 ' + scope + ' 产出第 ' + (i + 1) + ' 个方向：一句话定位、目标人群、卖点、建议强度档(L1/L2/L3)、风险与三轴坐标(volume/line/cmf)；范围 B/C 必含保守与先锋；正交要求任两方向至少 2 轴不同。只输出 JSON，不提问。\n风格DNA：' + JSON.stringify(dna) + '\n简报：' + JSON.stringify(args.brief),
      {
        label: 'S4 草图师-' + (i + 1),
        schema: {
          type: 'object',
          properties: {
            id: { type: 'string' }, line: { type: 'string', enum: ['upgrade', 'new'] },
            positioning: { type: 'string' }, targetUsers: { type: 'string' },
            sellingPoints: { type: 'array', items: { type: 'string' } },
            strength: { type: 'string', enum: ['L1', 'L2', 'L3'] },
            axes: { type: 'object' },
            portfolioKind: { type: 'string', enum: ['conservative', 'avant-garde'] },
            risks: { type: 'array', items: { type: 'string' } },
          },
          required: ['id', 'positioning', 'strength', 'axes'],
        },
      }
    ))
  );
  if (directions.some((d) => !d)) throw new Error('S4存在未完成的子代理，禁止当作成功');

  return { dna, baseline, directions, scope, nextGate: 'B' };
}
return main(args);
`
