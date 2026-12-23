---
name: revision-order
description: 产品设计 S8 修改单结构、局部修改 V1.1 与方向级重做 V2.0、修改对照说明、增量复审（换人或双签）与轮次上限规则。当需要处理门 C「改这里/重做」或计数修改轮次时使用。
whenToUse: 门 C 选「改这里」或「重做」后，生成修改单、版本号与复审要求时
---

# 修改返工（S8 / FR-8）

## 修改单结构
`{ id, candidateId, issue, expectation, priority, type: '局部'|'方向级', status }`

## 分支与版本
- 局部修改 → `V1.1`：调用 `pd_version_next(version, 'local')`，只改指定部位，输出**修改对照说明**（改了什么 / 为什么 / 影响）至 `08_修改记录/V1.1_对照说明.md`。
- 方向级重做 → 回 S4，`V2.0`：`pd_version_next(version, 'direction')`，另计方向级返工轮次。
- 全否决 → 回 S4 重做，标记「方向级返工」，另计轮次（FR-8.6）。

## 复审纪律
改动必须复审；增量复审至少换人或双签（P4）。复审只检验变更点与受影响维度。

## 轮次上限（FR-8.5 / AC-11）
修改 ≤2 轮含；第 3 轮起调用 `pd_revision_round` 得到 `allow:false`，自动提示「确认追加轮次 / 调整范围 / 重新发起项目」，**不自动继续**。
