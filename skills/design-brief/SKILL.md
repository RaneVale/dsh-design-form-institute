---
name: design-brief
description: 产品设计 S2 预填简报卡与门 A 确认：按来源优先级预填 BriefField，有图无冲突 0 题，冲突批量成一轮提问且不超过 3 题，冻结为 brief v1。当需要生成设计简报、处理门 A 确认或管理未确认字段时使用。
whenToUse: S1 审视完成后生成设计简报 v1，或门 A 提问者
---

# 设计简报与门 A（S2 / FR-2）

## BriefField 结构
`{ key, value, source, evidence?, confidence, confirmed, conflict? }`
`source` 取值：`user` | `image` | `product` | `competitor` | `research` | `assumption`。

## 预填优先级（P7）
用户直给 > 意向图读出 > 现有产品/竞品 > 调研建议（必须带来源链接）> 假设。

## 提问纪律（§8 / FR-2）
- **有意向图且无冲突 → 0 题**，只出预填确认卡。
- 提问批量成一轮，每题带 `id` / `options` / 推荐项 / 可自由输入；**≤3 题**，最多 1 轮追问。
- 只问：真正缺口、冲突项、范围判定歧义处。
- 只有影响体积/结构且来源为推断、未确认的新要素值得补问（§7）。
- 由 `pd_gate_questions(gate=A)` 生成题单，根 agent 调内置 `ask_user_question`；子代理禁止提问。

## 未确认字段
允许带 `confirmed:false` 继续（Q4），交付成果自动汇总「基于假设 / 未验证」一节。只有用户直接矛盾才停。

## 门 A 出口
审视卡 + 简报卡 + 范围判定（三者一并确认）→ 调 `pd_record_decision(gate=A)` 冻结为 `brief v1`。
