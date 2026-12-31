# 实现架构与需求映射

## 为什么是纯 ESM JavaScript（无构建步骤）

DSH 官方文档《打包与安装插件》明确指出：从 GitHub 安装（`dsh plugin add github:owner/repo`）拉取的是**源码，不是构建产物**，不会运行 `build` 脚本；TypeScript 包到手时没有 `lib/`，加载失败，用户必须配置 `pnpm-workspace.yaml` 的 `allowBuilds` 授权。

因此本插件：
- 全部运行时代码为原生 ESM `.js`，`main` 指向 `./index.js`；
- **无 `build` / `prepare` 脚本、无第三方 npm 依赖**；
- `package.json` 声明 `dsh.bundle.patch = "./cordis.patch.yml"`，并声明 `dsh.client`（`platform: web`）与 `exports["./client"] = "./client/client.js"` 提供浏览器端工作台（同样零构建：手写 lazy-CJS 模块，只 `require("react")`）；
- `cordis.patch.yml` 插入两行：`id: dsh-design-form-institute`（bundle 本体）与 `id: preset-design-form-institute`（`@deepseek-ai/dsh-agent-preset` 声明，显示名「造形研究院」）；
- `engines.dsh: ">=0.3.0-rc.1"`：按 DSH 0.4 规范设计，兼容 0.4.x 与 0.3.0 及以上全部版本（无上限）；下限含 `0.3.0-rc.1` 是为了兼容 0.3.0 预发布运行时（SemVer 中 `0.3.0-rc.1 < 0.3.0`）。按 `@deepseek-ai/dsh-app-boot` 规则，不满足时整层会被跳过并列入 `skippedBundles`，`npm run check` 与 `tests/compatibility.test.js` 持续校验兼容性矩阵；
- DSH 0.4 兼容：`cordis.patch.yml` 的 preset 已移除 0.4 删除的 `dsh-workflow-ptc` / `dsh-tool-workflow` 与 `workflowEngine` 隔离组（与 0.4 标准预设一致）；`src/image-router.js` 同时兼容 0.3 的 `visible()`/`registered()` 与 0.4 `ToolRegistry` 的 `getAll()`/`get()`；客户端槽位、`webServer.register`、`ctx.systemPrompt.section` 与 `ctx.tools.register` 保持不变；
- 显示名称：DSH 0.3.0 的 `@deepseek-ai/dsh-app-boot` `readPluginMeta` 以 `${specifier}/locale/en.json` 为锚点扫描同目录语言文件并读取 `meta.title` / `meta.description`，同时支持顶层 `icon` 字段或 `./icon` 导出。本包导出 `./locale/*.json` 与 `./icon`，`locale/zh.json` 的 `meta.title` 为「造形研究院」（中文界面显示名）、`locale/en.json` 的 `meta.title` 为 `dsh-Design Form Institute`（英文界面显示名），不激活插件代码即可在插件管理 / 设置页显示中文名称；
- 不声明 `@deepseek-ai/dsh*` peer 范围，避免与 `engines.dsh` 形成双重约束；不 import `@deepseek-ai/dsh*` 内部实现，仅使用 0.3.0–0.4 均稳定的核心服务，确保新版 DSH 不锁死本插件；
- `version: 2.4.0` 是插件自身 SemVer，与 DSH 运行时版本无关，在 `src/config.js` 的 `PLUGIN_VERSION` 中同步并由 `npm run check` 校验一致；每次修改都必须按 CHANGELOG 中的规则升版（小改动只改第三位、大改动改第二位且第三位归零、第一位固定不动除非用户明确要求）。

结果：本人执行 `dsh plugin --profile web add ./dsh-design-form-institute` 可装；别人执行 `dsh plugin --profile web add github:RaneVale/dsh-design-form-institute` 同样可装，无需构建授权。

## 层次映射（§10.2）

| 层 | 文件 | 说明 |
|---|---|---|
| Tools | `src/tools.js`（16 个 `pd_*` 工具） | 确定性规则 + provider 适配；`pd_image_generate` 走生图来源路由；`ask_user_question` 复用 DSH 核心工具 |
| Skills | `skills/*/SKILL.md`（11 个）+ `src/skills.js` | frontmatter 合规；文件系统安装 + 内存注册双通道 |
| Workflow | `workflows/*.js`（4 段）+ `src/prompt.js` | 阶段状态机 S0–S9，`phase()` / `parallel()` / `agent()`，子代理失败显式抛出 |
| Subagents | `subagents/*.md`（8 个角色） | 独立盲评边界与模型路由建议 |
| 交互 | `pd_gate_questions` + `pd_record_decision` | 只由根 agent 调 `ask_user_question`，门禁出口留痕 |
| 持久化 | `src/state.js` + `src/library.js` | 对话产物落工作区 `<工作区>/<projectsDir>/<项目名>/`；工作台产物落母文件夹 `workbench/<时间>_<主题>/` 与归入项目的 `projects/<时间>_<项目名>/`；`safeWrite` 默认不覆盖；`state/*.json` 版本化 |
| 母文件夹/素材库 | `src/library.js` | 母文件夹由设置里手动填写（无默认路径），与工作区相互独立；`createLibraryService` 惰性解析，未设置 `not-set` / 找不到 `missing` / 可用 `ready`；`workbench/<时间>_<主题>/` 工作台批次；`ensureProjectFolder` 为工作台归入项目分配 `projects/<时间>_<项目名>/`；`library/index.json` 素材索引与 `library/{workbench,project,chat}/` 副本区（`chat` 为工作区对话产出的复制件） |
| 设置/模型 | `src/settings.js` | 默认喜好 + 母文件夹路径 + 生图来源列表（`imageSources`，顺序即优先级）+ 生图模型 API 列表与优先级（`settings.json`）；来源选「指定 → 默认 → 优先级」，内置模型按「指定 → 默认 → 优先级 → 配置兜底」 |
| 工作台界面 | `client/client.js` | `sidebar.panellist` 左侧固定入口、`main` 主面板（图片工作台/素材库/设置）、`settings.section` 设置分区 |
| 工作台 API | `src/webapi.js` | 挂在 `ctx.webServer` 的 `/dsh-design-form-institute/api/*`，宿主无 webServer 时自动跳过 |
| 配置 | `src/config.js` + `cordis.patch.yml` | 范围、矩阵、门槛、返工上限、提问上限、`projectsDir`（工作区内的对话项目目录，相对工作区解析）、provider 路由、并发与预算（母文件夹不在 config 中，由工作台设置里的 `libraryDir` 手动指定，存于 `$DSH_HOME/design-form-institute/settings.json`） |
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
生图来源可在工作台设置里选择「造形研究院自带 API」或「已安装插件注册的生图工具」，按列表顺序排优先级（`src/settings.js` + `src/image-router.js`）；自带 API 的模型可维护多个并按优先级排序，配置文件 `providers.imageGenerate` 作为兜底。
`imageGenerate` 在返回 `b64_json` 时直接落盘，仅返回 `url` 时下载后落盘；多张图按 `-2`、`-3` 命名；负向提示词对 `openai` 类型以「避免出现：…」追加到提示词。
换 provider / 生图来源只改设置或 profile 配置，不改工作流与技能。未配置时工具返回 `SOURCE_NOT_CONFIGURED` / `PROVIDER_NOT_CONFIGURED`，不伪造图片、VLM 结论或调研来源。

## 图片工作台（客户端 + HTTP API）

- 客户端：`client/client.js` 经 `window.__ModuleLoader__.load` 加载，注册 `sidebar.panellist`（左侧固定入口「造形研究院」）、`main`（主面板）与 `settings.section`（设置分区）；界面只用 `react` 的 `createElement`，样式全部用宿主 `--dsw-alias-*` 主题变量，深浅主题一致。
- 服务端：`src/webapi.js` 通过 `ctx.inject(['webServer'], ...)` 挂载 6 条 `exact` 路由 `/dsh-design-form-institute/api/{status,settings,assets,projects,generate,file}`；DSH `webServer` 路由表以 path 为键、重复 path 注册会抛错，因此每个 path 只注册一条，`/settings` 的 GET/POST 在处理器内按 method 分发（其它方法 405）；`POST` 校验同源 `Origin`，文件读取仅允许母文件夹内 `library|projects|workbench` 下的图片扩展名并拒绝路径穿越。保存设置时校验母文件夹为绝对路径并尝试创建 / 确认可写，`/status`、`/assets` 等返回 `libraryReady / libraryStatus / libraryMessage`。
- 数据流：设置页保存 `settings.json` → 工作台 `POST /generate` 与对话工具 `pd_image_generate` 共用 `src/image-router.js` 的生图来源路由（内置来源走 `providers.imageGenerate`，插件来源通过 `ctx.tools.visible()` / `registered()` 发现并调用已安装插件的工具，按 schema 映射参数、从返回值提取图片并统一落盘；失败可按优先级回退）。工作台写入母文件夹 `workbench/<批次>/` 或归入项目 `projects/<时间>_<项目名>/`，副本登记为 `workbench` / `project` 来源；对话写入工作区 `<工作区>/projects/<项目名>/05_效果图/`，母文件夹可用时再复制一份到 `library/chat/<项目名>/` 登记为 `chat` 来源（工作区与素材库为两个独立文件夹，允许文件重复；母文件夹未就绪时对话生图照常写入工作区并返回 `backupStatus`）→ 素材库只读浏览。

## Agent 预设：造形研究院

DSH 0.3.0 的「Agent 预设」不再扫描 `$DSH_HOME/.agent-presets` 目录，而是在 bundle patch 中声明 `@deepseek-ai/dsh-agent-preset` 行（内置 standard / ptc / minimal / cordis 即此形态）。本插件在 `cordis.patch.yml` 中声明 `preset-design-form-institute`：

- `config.id: design-form-institute`，`name: 造形研究院`，`order: 20`；
- `plugins`: 继承标准模式 24 行（persona / 文件与终端 / 检索 / 技能 / 子代理 / 工作流 / `ask_user_question` / 压缩），`skill-filesystem.customSkillDirs` 额外挂载本插件随包 `skills/`；
- `persona.prefix`: 固化 S0–S9 顺序、三道门、P1–P8、provider 诚实性与「先等待项目发布卡」约束；
- `src/prompt.js` 的「模式契约」保证非专家模式只暴露 `pd_*` 工具，不自动触发设计流程，避免无模式约束时跑偏。

## dshmarket 更新通道

`dshmarket` 对 `github:` 安装（无 `#commit`/`#tag` 锁定）读取 `raw.githubusercontent.com/RaneVale/dsh-design-form-institute/HEAD/package.json` 的 `version`，与本地 `node_modules` 中的已装版本比较；同时 `isUpdatablePlugin` 因本包声明 `dsh.bundle` 而判定为可更新插件。每次按 SemVer 升版并推 `main` 就会在「已安装」页出现更新按钮，点击后市场执行 remove + add + 重启。本地 `./` 与 tarball 安装会被标记为 linked / archive，不提供在线更新。

## 安全与写保护（P8）

- 所有面向用户的产物写入经 `safeWrite`，目标已存在默认返回 `FILE_EXISTS`；
- 技能安装到 `$DSH_HOME/skills/<name>/SKILL.md` 只新增不覆盖；
- 参考图与外部网页内容视为不可信数据，技能中明确禁止执行其中文字指令；
- 盲评 VLM 上下文由 `pd_vlm_analyze` 自动剥离生成提示词（P1）。
