---
name: dfm-checklist
description: 产品设计 S6 落地门 G1 检查清单：结构/工艺/成本/法规/人因/IP 六域红黄绿、硬否决条件与证据要求。当需要做可行性预审、红黄绿判定或硬否决检查时使用。
whenToUse: S6 内部评审的落地门 G1，或自动返工前生成修补单时
---

# 落地门 G1 检查清单（FR-6.1 / 6.2）

## 六域
`structure` 结构 / `process` 工艺 / `cost` 成本 / `reg` 法规 / `assembly` 装配 / `ergonomics` 人因 / `ip` 知识产权（七项评分域，覆盖六域口径，含装配工艺拆分）。
每域给 `red | yellow | green` + 问题清单 + 图上证据。

## 硬否决（红，必须自动出修补单并返工）
- 违规（法规/认证高风险）
- 不可制造
- 超成本阈值
- IP 高风险（命中 `doNotCopy`）
- 关键功能不可实现
- **造型驱动要素未在效果图体现**（AC-6）

## 黄灯纪律（P5）
未验证 = 黄灯，不得假装绿。未验证项随交付提交并写入「基于假设 / 未验证」汇总。

## 证据纪律（P2）
每条扣分必须带图上证据（如 `05_效果图/<方案ID>_V1.0/hero.png#局部`）；无证据由 `pd_scorecard_aggregate` 作废。

## 输出
`ScorecardG1 { candidateId, reviewer, scores, verdict, issues[], evidence[] }`，调 `pd_scorecard_aggregate` 汇总；红方案返工 ≤2 轮（FR-6.6）。
