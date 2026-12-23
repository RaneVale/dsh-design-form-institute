---
name: style-dna-schema
description: 产品设计 S3 风格 DNA 六层结构、可迁移/不可照搬清单、CMF 方向与品类假设卡，输出冻结为 style v1。当需要解构风格意向、建立风格 DNA 或做 IP 合规底线检查时使用。
whenToUse: 门 A 确认后做 S3 风格定位，或需要填写风格 DNA 卡与品类假设卡时
---

# 风格 DNA 卡（S3 / FR-3）

## 六层结构（逐字段可编辑）
1. `overall` 整体风格
2. `volume` 体量比例
3. `lineCharacter` 线条性格
4. `surface` 曲面转折
5. `detailVocab` 细节语汇
6. `cmfMood` CMF 情绪

## IP 合规底线
- `transferable[]`：可迁移的抽象风格语汇（比例关系、情绪、工艺气质）。
- `doNotCopy[]`：不可照搬的具体特征（品牌符号、专利造型、标志性分件），**写入生成硬约束**。
- 用 `pd_similarity_check` 对竞品描述与候选方案做文本/特征命中检查。

## 其他产出
- 调研 / 竞品分析：必须带来源 URL；无来源一律降级为假设，不编造调研数据。
- CMF 方向 2–3 套。
- 品类假设卡 `CategoryBaseline`：功能 / 结构 / 法规 / 人因 / 成本结构，**须确认后才生效**。
- 多源 DNA 冲突需人裁决权重，禁止自动平均（FR-3.5）。

## 输出
调用 `pd_style_dna` 写入 `03_风格定位_DNA.md` 与 `state/style.json`，调 `pd_record_decision` 冻结为 `style v1`。
