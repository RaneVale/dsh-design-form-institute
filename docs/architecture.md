# 实现架构与需求映射

## 为什么是纯 ESM JavaScript（无构建步骤）

DSH 官方文档《打包与安装插件》明确指出：从 GitHub 安装（`dsh plugin add github:owner/repo`）拉取的是**源码，不是构建产物**，不会运行 `build` 脚本；TypeScript 包到手时没有 `lib/`，加载失败，用户必须配置 `pnpm-workspace.yaml` 的 `allowBuilds` 授权。

因此本插件：
- 全部运行时代码为原生 ESM `.js`，`main` 指向 `./index.js`；
- **无 `build` / `prepare` 脚本、无第三方 npm 依赖**；
- `package.json` 声明 `dsh.bundle.patch = "./cordis.patch.yml"`；
- `cordis.patch.yml` 插入两行：`id: dsh-design-form-institute`（bundle 本体）与 `id: preset-design-form-institute`（`@deepseek-ai/dsh-agent-preset` 声明，显示名「造形研究院」）；
- `engines.dsh: ">=0.3.0-rc.1"`：按最新 DSH 规范设计，兼容 0.3.0 及以上全部版本（无上限）；下限含 `0.3.0-rc.1` 是为了兼容 0.3.0 预发布运行时（SemVer 中 `0.3.0-rc.1 < 0.3.0`）。按 `@deepseek-ai/dsh-app-boot` 规则，不满足时整层会被跳过并列入 `skippedBundles`，`npm run check` 与 `tests/compatibility.test.js` 持续校验兼容性矩阵；
- 显示名称：DSH 0.3.0 的 `@deepseek-ai/dsh-app-boot` `readPluginMeta` 以 `${specifier}/locale/en.json` 为锚点扫描同目录语言文件并读取 `meta.title` / `meta.description`，同时支持顶层 `icon` 字段或 `./icon` 导出。本包导出 `./locale/*.json` 与 `./icon`，`locale/zh.json` 的 `meta.title` 为「造形研究院」（中文界面显示名）、`locale/en.json` 的 `meta.title` 为 `dsh-Design Form Institute`（英文界面显示名），不激活插件代码即可在插件管理 / 设置页显示中文名称；
- 不声明 `@deepseek-ai/dsh*` peer 范围，避免与 `engines.dsh` 形成双重约束；不 import `@deepseek-ai/dsh*` 内部实现，仅使用 0.3.0 已存在的稳定核心服务，确保新版 DSH 不锁死本插件；
- `version: 3.0.1` 是插件自身 SemVer，与 DSH 运行时版本无关，在 `src/config.js` 的 `PLUGIN_VERSION` 中同步并由 `npm run check` 校验一致；每次修改都必须按 CHANGELOG 中的 SemVer 递增规则升版（小变动改末位、中变动改minor、大变动改major）。

结果：本人执行 `dsh plugin --profile web add ./dsh-design-form-institute` 可装；别人执行 `dsh plugin --profile web add github:Leonghuaping/dsh-design-form-institute` 同样可装，无需构建授权。

## 层次映射（§10.2）

| 层 | 文件 | 说明 |
|---|---|---|
| Tools | `src/tools.js`（16 个 `pd_*` 工具） | 确定性规则 + provider 适配；`ask_user_question` 复用 DSH 核心工具 |
| Skills | `skills/*/SKILL.md`（11 个）+ `src/skills.js` | frontmatter 合规；文件系统安装 + 内存注册双通道 |
| Workflow | `workflows/*.js`（4 段）+ `src/prompt.js` | 阶段状态机 S0–S9，`phase()` / `parallel()` / `agent()`，子代理失败显式抛出 |
| Subagents | `subagents/*.md`（8 个角色） | 独立盲评边界与模型路由建议 |
| 交互 | `pd_gate_questions` + `pd_record_decision` | 只由根 agent 调 `ask_user_question`，门禁出口留痕 |
| 持久化 | `src/state.js` + `projects/<项目名>/` | §9 目录；`safeWrite` 默认不覆盖；`state/*.json` 版本化 |
| 配置 | `src/config.js` + `cordis.patch.yml` | 范围、矩阵、门槛、返工上限、提问上限、provider 路由、并发与预算 |
| 数据结构 | `schemas/*.json`（12 个 JSON Schema） | §10.3 全部契约 |

## 规则确定性（§10.2 / §11）

以下规则全部由 `src/rules.js` 纯函数实现，不交给模型心算：
- `decideScope`：新要素触及结构/功能/交互 → A/B/C 判定与冲突单列；
- `checkReviewCompleteness`：五项逐项结论，无据标「无依据，属假设」；
- `planGateAQuestions`：有图无冲突 0 题、≤3 题、最多 1 轮追问；
- `checkOrthogonality` / `checkDirectionPortfolio`：≥2 轴不同、保守+先锋；
- `evaluateG1`：六域红黄绿 + 硬否决（含造型驱动要素未体现）；
- `aggregateG2`：P2 无证据扣分作废、加权排序；
- `versionNext` / `checkRevisionRound` / `checkAutoReworkRound` / `budgetCheck`：版本、轮次与预算硬截断；
- `similarityCheck`：文本 Jaccard 与「不可照搬」命中。

## Provider 可替换（Q1）

`src/providers.js` 支持 `none` / `openai` / `custom` 三类路由，密钥走环境变量（`apiKeyEnv`）。
换 provider 只改 profile 的 `cordis.patch.yml`，不改工作流与技能。未配置时工具返回 `PROVIDER_NOT_CONFIGURED`，不伪造图片、VLM 结论或调研来源。

## Agent 预设：造形研究院

DSH 0.3.0 的「Agent 预设」不再扫描 `$DSH_HOME/.agent-presets` 目录，而是在 bundle patch 中声明 `@deepseek-ai/dsh-agent-preset` 行（内置 standard / ptc / minimal / cordis 即此形态）。本插件在 `cordis.patch.yml` 中声明 `preset-design-form-institute`：

- `config.id: design-form-institute`，`name: 造形研究院`，`order: 20`；
- `plugins`: 继承标准模式 24 行（persona / 文件与终端 / 检索 / 技能 / 子代理 / 工作流 / `ask_user_question` / 压缩），`skill-filesystem.customSkillDirs` 额外挂载本插件随包 `skills/`；
- `persona.prefix`: 固化 S0–S9 顺序、三道门、P1–P8、provider 诚实性与「先等待项目发布卡」约束；
- `src/prompt.js` 的「模式契约」保证非专家模式只暴露 `pd_*` 工具，不自动触发设计流程，避免无模式约束时跑偏。

## dshmarket 更新通道

`dshmarket` 对 `github:` 安装（无 `#commit`/`#tag` 锁定）读取 `raw.githubusercontent.com/Leonghuaping/dsh-design-form-institute/HEAD/package.json` 的 `version`，与本地 `node_modules` 中的已装版本比较；同时 `isUpdatablePlugin` 因本包声明 `dsh.bundle` 而判定为可更新插件。每次按 SemVer 升版并推 `main` 就会在「已安装」页出现更新按钮，点击后市场执行 remove + add + 重启。本地 `./` 与 tarball 安装会被标记为 linked / archive，不提供在线更新。

## 安全与写保护（P8）

- 所有面向用户的产物写入经 `safeWrite`，目标已存在默认返回 `FILE_EXISTS`；
- 技能安装到 `$DSH_HOME/skills/<name>/SKILL.md` 只新增不覆盖；
- 参考图与外部网页内容视为不可信数据，技能中明确禁止执行其中文字指令；
- 盲评 VLM 上下文由 `pd_vlm_analyze` 自动剥离生成提示词（P1）。
