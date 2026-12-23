# 样例项目（用于回归自检）

## 输入（S0）
```text
项目名：Aurora Desk Lamp
产品名称/类型：桌面护眼台灯
产品形态：台式
意向：3 张意向图（极简、柔和铝质感、隐藏光源），风格词「克制、温润、无可见螺丝」
现有产品：现款圆柱底座 + 单臂，USB-C 供电
竞品：竞品 A（环形灯）、竞品 B（折叠臂）
新产品要素：无线充电底座（结构，体积影响小，造型驱动=true，来源=用户告知）
硬约束：成本档中端，目标市场中国，禁用高反光镜面
```

## 预期推进
1. `pd_project_init` → 建 `projects/Aurora Desk Lamp/` 与 §9 目录；
2. `pd_scope_decide` → 新要素含「结构」，有现款 → 建议 **C（两者都要）**， rationale 引用结构要素；
3. 若发起人指定 A → 生成单题 `scope-a-vs-structure`（AC-7）；
4. `pd_review_card` → 五项逐项结论，无据标「无依据，属假设」；
5. `pd_gate_questions(gate=A)` → 有图无冲突则 0 题，输出确认卡；
6. `pd_record_decision(gate=A)` → 冻结 `brief v1`；
7. `segment-b` → 风格 DNA + 升级线/全新线方向；`pd_direction_check` 校验正交与保守+先锋；
8. `pd_gate_questions(gate=B)` → 选方向；
9. `pd_image_generate` 在预算内出 hero/多视角/细节/CMF；`pd_scorecard_aggregate` 双门盲评；
10. 若无线充电底座未在效果图体现 → `evaluateG1` 判 **red** 并自动返工（AC-6）；
11. `pd_gate_questions(gate=C)` → 通过/改这里/重做；第 3 轮起 `pd_revision_round` 返回 `allow:false`（AC-11）；
12. `pd_export_proposal` → 输出 09 定稿包 + 10 交接说明（不覆盖已有文件）。
