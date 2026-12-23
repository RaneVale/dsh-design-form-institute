# 验收标准映射（AC-1 – AC-13）

`npm test` 覆盖全部确定性验收规则；其余需在运行中的 DSH 会话配合图像/VLM provider 实测。

| # | 场景 | 实现位置 | 验证方式 |
|---|---|---|---|
| AC-1 | 项目名 + 形态 + 3 张意向图，0 题进门 B | `planGateAQuestions` + `pd_gate_questions` | 单测 `gate A 有图无冲突 0 题` |
| AC-2 | 无意向图，调研出 3 风格方向带来源 | `pd_web_research` + `style-dna-schema` | 需配置检索 provider 实测 |
| AC-3 | 范围 A 不出现全新方向，含现款对照页 | `decideScope` + `pd_direction_check` + `proposal-template` | 单测 + 交付检查 |
| AC-4 | 范围 B 不加载现款结构约束、保留识别锚点 | `sketch-prompt` + `segment-b` | 流程校验 |
| AC-5 | 范围 C 两线并行 + 并排对比页 | `segment-b` + `proposal-template` | 流程校验 |
| AC-6 | 造型驱动要素未体现 → G1 判红并返工 | `evaluateG1`（missingFeatures） | 单测 `造型驱动要素未体现判红` |
| AC-7 | 范围建议与发起人意图冲突 → 单题提问 | `decideScope` → `planGateAQuestions` | 单测 `范围冲突单题提问` |
| AC-8 | 某方案红 → 自动返工 ≤2 轮，只看到改了什么 | `pd_scorecard_aggregate` + `checkAutoReworkRound` | 单测 |
| AC-9 | 门 C 改这里 → V1.1 + 对照 + 复审 | `versionNext` + `revision-order` + `segment-d` | 单测版本号 |
| AC-10 | 门 C 重做 → 回 S4，V2.0，计方向级轮次 | `versionNext('direction')` + `pd_revision_round` | 单测 |
| AC-11 | 修改第 3 轮不自动继续 | `checkRevisionRound`（allow:false + 3 选项） | 单测 |
| AC-12 | 评审分数无证据 → 聚合作废 | `aggregateG2`（invalidated） | 单测 |
| AC-13 | 介入 ≤3 次；不覆盖源文件；§9 目录；遗留问题随交付 | `safeWrite` + `recordDecision` + `pd_export_proposal` | 单测写保护与目录结构 |

## 安装验收（GitHub 分享）

- `npm run check`：校验所有 JS 语法、11 个 SKILL.md frontmatter、12 个 JSON Schema、cordis.patch.yml、package.json `files` 清单、工作流脚本可解析；
- `npm test`：确定性规则 + 模拟 Cordis 宿主加载测试；
- `npm pack --dry-run`：确认打包内容包含全部运行时资源；
- `dsh plugin --profile <name> add ./dsh-product-design-workflow`：本人本地安装；
- `dsh plugin --profile <name> add github:Leonghuaping/dsh-product-design-workflow`：他人从 GitHub 直接安装（无需 allowBuilds）。
