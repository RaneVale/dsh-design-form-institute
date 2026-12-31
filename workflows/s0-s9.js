/**
 * S0–S9 工作流总览与入口索引。
 *
 * 由于三道门必须由根 agent 调 ask_user_question，完整流程拆成 4 段，
 * 每段对应一份参考执行脚本（DSH 0.4 已移除 `workflow` 工具，由根 agent 按阶段驱动子代理执行，
 * 均不发起人机交互）：
 *
 *   S0 项目发布（根 agent 调 pd_project_init）
 *      ↓
 *   segment-a-s1-s2.js  → 门 A（pd_gate_questions + ask_user_question + pd_record_decision）
 *      ↓
 *   segment-b-s3-s4.js  → 门 B（同上）
 *      ↓
 *   segment-c-s5-s6.js  → 门 C（同上）
 *      ↓
 *   segment-d-s8-s9.js  → 签核归档
 */
export { meta as metaA, script as scriptA } from './segment-a-s1-s2.js'
export { meta as metaB, script as scriptB } from './segment-b-s3-s4.js'
export { meta as metaC, script as scriptC } from './segment-c-s5-s6.js'
export { meta as metaD, script as scriptD } from './segment-d-s8-s9.js'

export const SEGMENTS = Object.freeze([
  { stage: 'S1–S2', file: 'workflows/segment-a-s1-s2.js', gate: 'A' },
  { stage: 'S3–S4', file: 'workflows/segment-b-s3-s4.js', gate: 'B' },
  { stage: 'S5–S6', file: 'workflows/segment-c-s5-s6.js', gate: 'C' },
  { stage: 'S8–S9', file: 'workflows/segment-d-s8-s9.js', gate: '签核' },
])
