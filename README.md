# dsh-Design Form Institute（dsh-design-form-institute）

**dsh-Design Form Institute · 产品设计全流程插件 for DeepSeek Harness（DSH）** — 按《产品设计全流程插件 — 开发要求文档 v1.1》实现。

项目发起人只需输入「项目名 + 产品形态 + 意向」，工作流自动完成 **项目审视 → 风格定位 → 方向发散 → 效果图 → 内部双门盲评 → 自动返工 → 方案评审 → 修改定稿 → 交付归档**（S0–S9），发起人仅在 **门 A / 门 B / 门 C** 介入。

> **纯 ESM JavaScript · 零构建步骤 · 零第三方运行时依赖** — 从 GitHub 直接安装无需 `allowBuilds` 授权。

**插件版本：`3.0.0`** · **DSH 兼容性：`>=0.3.0-rc.1`（0.3.0 及以上全部版本）** · **显示名称：dsh-Design Form Institute**

---

## 显示名称「dsh-Design Form Institute」

DSH 0.3.0 起，插件管理 / 设置页读取 bundle 导出的本地化元数据，而不是直接显示技术包名。本插件随包提供：

| 文件 | 作用 |
|---|---|
| `locale/zh.json` | `meta.title: dsh-Design Form Institute` + 中文 `meta.description`，中文界面显示此名称 |
| `locale/en.json` | `meta.title: dsh-Design Form Institute` + 英文说明；DSH 0.3.0 的 `readPluginMeta` 以 `locale/en.json` 为读取锚点，不可省略 |
| `icon.svg` | 无文字、自包含图标（≤ 256 KiB），在浅色/深色主题下均可辨认 |
| `package.json` | 导出 `./locale/*.json`、`./icon`，声明顶层 `icon` 字段，并把上述文件纳入 `files` |

这些信息在**不激活插件代码**的情况下读取，安装后即可在插件详情与设置页看到名称「dsh-Design Form Institute」。技术包名为 `dsh-design-form-institute`（npm 包名强制小写 kebab-case，是 DSH bundle specifier 与 dshmarket 更新链路的标识）；**Agent 预设显示名同为「dsh-Design Form Institute」**（技术 id 为 `design-form-institute`）。

## 版本与 DSH 兼容性

**设计基线：按最新版 DSH 规范设计，运行时兼容 `0.3.0-rc.1` 及以上所有版本（不设上限）。**

| 字段 | 取值 | 说明 |
|---|---|---|
| `version` | `3.0.0` | 插件自身 SemVer，与 DSH 版本无关，用于升级、tarball 文件名与 GitHub tag |
| `engines.dsh` | `>=0.3.0-rc.1` | DSH 运行时版本下限；无上限，新版 DSH 自动兼容 |
| `engines.node` | `>=18` | Node.js 最低版本 |
| `peerDependencies["@deepseek-ai/dsh*"]` | 不声明 | 避免与 `engines.dsh` 形成双重约束 |

**为什么下限写 `>=0.3.0-rc.1` 而不是 `>=0.3.0`？**
按 SemVer，`0.3.0-rc.1 < 0.3.0`，写 `>=0.3.0` 会把 0.3.0 的预发布版排除在外；`>=0.3.0-rc.1` 同时覆盖 `0.3.0-rc.1`、`0.3.0-rc.3`、`0.3.0` 正式版及所有更高版本。DSH 在 `engines.dsh` 不满足时会跳过整个组合包（列入 `skippedBundles`），除非用户在 `compatibility.json` 做精确版本豁免。

**兼容性承诺（每次迭代遵守）**
- 新功能按最新 DSH 官方文档设计，只依赖 `0.3.0` 已提供的稳定核心服务（`ctx.tools.register`、`ctx.systemPrompt.section`、`ctx.on('dispose')`、内置 `ask_user_question` 与 `workflow-engine`）；
- 不 import `@deepseek-ai/dsh*` 内部实现，不设定 `engines.dsh` 上限，因此 DSH 升级不会锁死本插件；
- 若未来必须使用更高版本才有的能力，须带降级分支，使 `0.3.0-rc.1` 仍可完整运行；只有确实要放弃 `0.3.0` 时才提高下限，并以插件主版本升级 + `CHANGELOG.md` 说明。

**版本递增规则（每次修改必升版）**：起始 `1.0.0`，小变动改末位（`1.0.0` → `1.0.1`），中变动改小数点后第一位（`1.0.1` → `1.1.0`），大变动改小数点前（`1.1.0` → `2.0.0`）。每次改动都要同步 `package.json` 的 `version`、`src/config.js` 的 `PLUGIN_VERSION`、[CHANGELOG.md](./CHANGELOG.md) 条目，推送 `main` 并打 `v<version>` tag 与 Release；`npm run check` 会校验版本一致性、CHANGELOG 条目与兼容性矩阵。

---

## 一键安装

### 别人从 GitHub 安装（推荐，分享给他人）

```sh
# 仓库地址：https://github.com/Leonghuaping/dsh-design-form-institute
dsh plugin --profile web add github:Leonghuaping/dsh-design-form-institute
```

可锁定 commit 保证可复现：

```sh
dsh plugin --profile web add github:Leonghuaping/dsh-design-form-institute#<commit-sha>
```

> **从旧包名迁移（v2.x → v3.0.0）**：包名与仓库名已统一为 `dsh-Design Form Institute`（技术包名 `dsh-design-form-institute`，预设 id `design-form-institute`）。旧仓库 `Leonghuaping/dsh-product-design-workflow` 由 GitHub 自动重定向到新仓库，旧安装来源仍可解析到新版；建议执行：
>
> ```sh
> dsh plugin --profile web remove dsh-product-design-workflow
> dsh plugin --profile web add github:Leonghuaping/dsh-design-form-institute
> ```

### 本人本地安装（开发 / 未推送时）

```sh
# 在本仓库目录执行（仅用于本地开发调试）
dsh plugin --profile web add ./
# 或指定绝对路径
dsh plugin --profile demo add /abs/path/to/dsh-design-form-institute
```

> **想在 dshmarket 里一键更新，必须用 `github:` 来源安装**（见下节）。`./` 本地路径安装会被市场标记为 linked，无法在线更新。

验证层已挂载：

```sh
dsh --profile web --dump-config   # 应看到 "# == dsh-design-form-institute" 层
dsh --profile web                 # 启动 DSH
```

> 若你使用 DSH Desktop，其 `desktop` profile 由桌面应用管理，公开 CLI 不能直接修改它；请用 Desktop 的插件管理界面安装 GitHub 仓库，或新开一个 CLI 管理的 profile（如 `web` / `demo`）运行插件。详见 [INSTALL.md](./INSTALL.md)。

---

## 开启「dsh-Design Form Institute」Agent 预设（推荐）

安装后，插件会在 `cordis.patch.yml` 中声明一个 Agent 预设（`@deepseek-ai/dsh-agent-preset`，id `design-form-institute`）：

1. 打开 **设置 → Agent 预设 → 自定义**，找到 **「dsh-Design Form Institute」**；
2. 选中它并新建会话（已有非空会话不能切换预设，需新建空白会话）；
3. 在该模式下发布项目，Agent 会自动按 S0–S9 全流程执行，无需再手动提醒它用哪个插件、按什么顺序走。

该模式包含标准模式的完整工具面（文件、终端、检索、子代理、工作流、问答、技能等），并额外固化了本插件的 persona 与 11 个技能目录；未开启该模式时，本插件只提供 `pd_*` 确定性工具，不会把日常编码或问答误当成设计项目。

## 使用方法

开启「dsh-Design Form Institute」预设后，在 DSH 会话中说：

```text
发布项目：项目名「Aurora Desk Lamp」，台式护眼台灯，3 张意向图（极简、柔和铝质感、隐藏光源），
现款为圆柱底座单臂，新增无线充电底座，硬约束：中端成本、禁用高反光镜面。
```

根 agent 会按 S0–S9 推进，并在三道门用内置 `ask_user_question` 收集决策：

| 门 | 阶段 | 发起人只做 | 提问量 |
|---|---|---|---|
| A | S2 | 确认审视卡 + 简报卡 + 改造范围 | 有图无冲突 **0 题**；冲突 ≤3 题 |
| B | S4 | 选 1 个方向 / 全要 / 否决 | 0 题（选方向不算提问） |
| C | S7 | 通过 / 改这里 / 重做 | 0 题 |

## 手动安装后在 dshmarket 中更新

只要用 `github:` 来源手动安装，就能在 **插件市场（dshmarket）→ 已安装** 页看到「可更新 / 更新」按钮：

```sh
dsh plugin --profile web add github:Leonghuaping/dsh-design-form-institute
```

工作原理：`dshmarket` 对 `github:` 安装读取远端 `raw.githubusercontent.com/Leonghuaping/dsh-design-form-institute/HEAD/package.json` 的 `version`，与本地已装版本比对；本插件每次修改都按 SemVer 升版并打 `v<version>` tag，因此每次发版都会触发更新提示。点击「更新」后市场执行「移除旧版 → 安装新版 → 重启 DSH」。

注意：
- **不要**加 `#<commit>` / `#<tag>` 锁定（锁定后按固定 ref 判定，不会跟随主线更新）；
- **不要**用 `./` 本地路径安装长期使用的版本（会被市场标为 linked，不提供在线更新）；
- 本包纯 ESM、无构建脚本，市场更新无需 `allowBuilds` 授权。

## 配置图像生成 / VLM / 检索 provider

默认 `type: none`，工具会如实返回 `PROVIDER_NOT_CONFIGURED`，**不伪造图片、评分或调研来源**。
在 profile 的 `cordis.patch.yml`（或本包 patch 的 config 覆盖）中配置：

```yaml
- id: dsh-design-form-institute
  name: dsh-design-form-institute
  config:
    providers:
      imageGenerate:
        type: openai
        endpoint: https://your-image-api/v1/images/generations
        apiKeyEnv: YOUR_IMAGE_API_KEY
        model: gpt-image-1
        timeoutMs: 120000
      vlmAnalyze:
        type: openai
        endpoint: https://your-vlm-api/v1/chat/completions
        apiKeyEnv: YOUR_VLM_API_KEY
        model: gpt-4o-mini
        timeoutMs: 90000
      webResearch:
        type: custom
        endpoint: https://your-search-api/search
        apiKeyEnv: YOUR_SEARCH_API_KEY
        timeoutMs: 30000
```

换 provider 只改配置，不改工作流、技能或规则代码。评审官必须能看图（VLM），否则审美门失效。

---

## 目录一览

```text
├── index.js                  apply(ctx) 插件入口
├── cordis.patch.yml          DSH bundle patch（bundle + dsh-Design Form Institute preset 两行）
├── locale/zh.json            显示名称「dsh-Design Form Institute」与说明
├── locale/en.json            英文显示名（DSH 0.3.0 本地化资源锚点）
├── icon.svg                  插件图标
├── package.json              dsh.bundle manifest
├── src/                      确定性规则、状态、provider、工具、技能注入、提示词
├── skills/                   11 个 SKILL.md（项目审视、简报、DNA、草图、DFM、审美、报告、修改单、提案、交接、门禁）
├── workflows/                S0–S9 四段工作流脚本
├── subagents/                8 个角色定义（含盲评边界与模型路由）
├── schemas/                  12 个 JSON Schema（§10.3 实现契约）
├── presets/                  可选能力检查片段
├── docs/                     原始需求文档、架构与验收映射
├── examples/                 样例项目
└── tests/                    单元测试与模拟宿主加载测试
```

## 自检

```sh
npm run check   # 语法、frontmatter、JSON Schema、YAML、files 清单、工作流脚本
npm test        # 确定性规则 + 模拟 Cordis 宿主加载
npm pack --dry-run
```

详细安装排障见 [INSTALL.md](./INSTALL.md)，验收映射见 [docs/acceptance.md](./docs/acceptance.md)。

## 许可

MIT
