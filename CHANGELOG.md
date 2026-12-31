# 更新日志

本插件使用独立的 SemVer 版本号（`package.json` 的 `version`），**与 DSH 运行时版本不对应、不绑定**，起始版本 `1.0.0`。

## 版本递增规则（强制，每次修改都要升版）

> **任何一次修改都相当于一次版本调整**：只要改动了代码、配置、技能、工作流、Schema、测试或文档，就必须按下表递增一次版本号，不允许「改了但不升版」的提交。

| 变动级别 | 改动位置 | 规则 | 示例 |
|---|---|---|---|
| 小改动 | 第三位（patch） | 只改末位 +1 | `2.1.2` → `2.1.3` |
| 大改动 | 第二位（minor） | 中间位 +1，第三位归零 | `2.1.2` → `2.2.0` |
| 第一位（major） | 固定不动 | 除非用户明确要求，否则任何时候都不改第一位 | 保持 `2.x.x` |

> 按用户 2026-12-25 要求：不再使用「中变动改 minor / 大变动改 major」的旧规则；后文历史条目中的「小变动 / 中变动 / 大变动」为当时旧规则的记录，从 `2.1.2` 起按上表执行。

每次升版必须同步完成：

1. `package.json` 的 `version`；
2. `src/config.js` 的 `PLUGIN_VERSION`（`npm run check` 会校验两者一致）；
3. 本文件顶部新增 `## <version>` 条目，写明本次改动；
4. 推送 `main` 并打 `v<version>` tag、发布 GitHub Release；
5. 文档中出现具体版本号时一并更新。

## 版本与 DSH 兼容性策略

| 字段 | 作用 | 本插件取值 |
|---|---|---|
| `version` | 插件自身发布版本，用于升级、tarball 文件名与 GitHub Release/tag | `2.4.0` |
| `engines.dsh` | 声明支持的 DSH 运行时 SemVer 范围；不满足时安装/启动拒绝或跳过整层 | `>=0.3.0-rc.1`（0.3.0 及以上，含 0.4.x，无上限） |
| `peerDependencies["@deepseek-ai/dsh*"]` | 未声明 `engines.dsh` 时才由 DSH 逐项校验；此处不重复约束 | **不声明** |
| `engines.node` | Node.js 最低版本 | `>=18` |

**版本策略：按最新版 DSH 规范设计，运行时兼容 `0.3.0-rc.1` 及以上全部版本（不设上限）。** 下限写 `>=0.3.0-rc.1` 而不是 `>=0.3.0`，是因为 SemVer 中 `0.3.0-rc.1 < 0.3.0`，写 `>=0.3.0` 会把 0.3.0 的预发布版排除在外。`npm run check` 与 `tests/compatibility.test.js` 会以兼容性矩阵持续校验该下限与无上限策略。

本版本起放弃 `0.2.2` 支持，按 DSH `0.3.0` 的展示元数据规范（`locale/en.json` 锚点 + `locale/zh.json` 中文名 + `icon.svg`）提供中文显示名；不 import `@deepseek-ai/dsh*` 内部实现，不设 `engines.dsh` 上限，因此 DSH 升级不会锁死本插件。

---

## 2.4.0

- **全功能 BUG 排查与修复（20 处）**：
  - 生图路由 `extractImages` 不再只认固定字段名，任意字段的图片路径 / data URL / base64 均可识别，同时跳过输入回显字段避免误提取提示词中的 URL；JSON 字符串解析失败时继续按文本提取；多图下载失败不再导致编号跳号；修复 data URL 尾部混入文本的问题；
  - `vlmAnalyze` / `webResearch` 网络异常改为返回结构化 `PROVIDER_REQUEST_FAILED`，评审图片缺失返回 `IMAGE_FILE_MISSING`（P1 评审不得静默少看图）；补齐 GIF 魔数识别；
  - 工作台「自动」来源不再锁定 `sourceId`，设置中的「失败时自动尝试下一个」真正生效；来源 / 模型下拉改为监听 id 集合而非列表长度，替换来源后不再出现失效选中；
  - 保存空生图来源列表时自动补内置来源，与读取逻辑一致；超时参数增加 1 小时上限；
  - 素材备份目录先校验在母文件夹内再落盘；母文件夹缓存校验目录类型；损坏的项目映射容错；
  - `pd_image_generate` 拒绝 `outputPath` 指向项目目录本身或含 NUL，对话备份强制校验相对路径不越界；`safeWrite` 改用 `relative` 判定边界；`/file` 文件竞态删除返回 404；G1 缺失域判断兼容 `null`；精简 profile 下 `ctx.get('skills')` 异常容错；
  - Node 18.0–18.16 无 `AbortSignal.timeout` 的降级兼容；
  - 修正 `cordis.patch.yml` 中 `settings.json` 与 `projectsDir` 注释、工作流脚本中已移除的 `workflow` 工具描述；
- 新增 `tests/providers.test.js` 与 10 项回归测试，`npm run check` 全过、`npm test` **73/73** 通过；
- 本次属大改动（多模块行为修复与工作台回退逻辑修正）：`2.3.0` → `2.4.0`（第二位 +1，第三位归零，第一位固定不动）。

---

## 2.3.0

- **修复 DSH 0.4 兼容（按 DSH 0.4 官方升级指南核对）**：从 `cordis.patch.yml` 的「造形研究院」Agent 预设中删除 DSH 已移除的 `@deepseek-ai/dsh-workflow-ptc`、`@deepseek-ai/dsh-tool-workflow` 与仅供其使用的 `workflowEngine: true` 隔离组，子代理行平铺，与 0.4 标准预设一致；避免 0.4 下 preset 挂载判定 invalid 导致新建会话失败；
- **跨插件生图发现兼容 0.4 `ToolRegistry`**：`src/image-router.js` 在 `visible()`/`registered()` 之外回退到 0.4 的 `getAll()`/`get()`，工具执行签名 `execute(args, exec)` 与 0.4 保持一致；客户端槽位（`sidebar.panellist` / `main` / `settings.section`）、`webServer.register`、`ctx.systemPrompt.section` 与 `ctx.tools.register` 均经 0.4 源码核对无破坏性变更；未使用 `ctx.on()` 布尔简写或点号关联服务键；
- `presets/product-design.cordis.yml` 同步移除 workflow 挂载说明，改用 `subagent` 委派；`scripts/check.js` 与测试中新增「不得引用 0.4 已移除项」守卫及 0.4.x 兼容性矩阵，`INSTALL.md` 增加 0.4 升级故障排查项；
- `engines.dsh` 保持 `>=0.3.0-rc.1`（已覆盖 0.4.x，不设上限），文档同步标注兼容 DSH 0.4；本次属大改动（兼容基线升级到 0.4、预设结构重构）：`2.2.0` → `2.3.0`（第二位 +1，第三位归零，第一位固定不动）。

---

## 2.2.0

- **重写生图调度，支持选择已安装插件生图**：新增「生图来源」抽象（内置 API / 已安装插件工具），工作台与对话 `pd_image_generate` 共用同一套来源与优先级；可以按设置为「造形研究院自带 API」或某个已安装插件注册的生图工具，也可两者共存并设置优先级与失败自动回退；
- **自动扫描已安装插件的生图工具**：`src/image-router.js` 通过 DSH `ctx.tools.visible()` / `registered()` 发现其它插件注册的工具，按工具名与描述识别生图候选并排除本插件与非生图工具；设置页提供「重新扫描」与「手动填写插件工具名」入口；
- **通用工具适配**：按目标工具 JSON Schema 智能映射 prompt / negativePrompt / size / aspect / count / outputPath / seed / model，检查必填字段；从工具返回中提取本地图片路径、data URL、base64、图片链接与 Markdown 图片（含 MCP `content` 文本），统一落盘并归一化为内置 provider 的返回结构；不再保存任何插件的 API Key 明文；
- **工作台界面**：「图片工作台」新增「生图来源」下拉（选择插件来源时模型下拉注明由插件决定）；「设置」新增「生图来源与优先级」面板（扫描结果一键添加、启用/停用、上移/下移、删除、默认来源、失败自动尝试下一个来源），保留原「生图模型 API 与优先级」用于内置来源；
- **HTTP API**：新增 `GET /sources`（扫描已安装插件生图工具），`/status`、`/settings` 增加 `sources` / `discoveredTools` / `fallback`，`POST /settings` 保存 `imageSources` 与 `preferences.defaultSourceId`，`POST /generate` 支持 `sourceId`；
- **测试**：新增 `tests/image-router.test.js`（工具发现、参数映射、图片提取、来源优先级与回退、设置持久化）与工作台插件生图集成测试（60/60 通过）；
- 本次属大改动（生图链路重写 + 新设置与 API）：`2.1.2` → `2.2.0`（第二位 +1，第三位归零，第一位不动）。

---

## 2.1.2

- **按用户要求调整版本号为 `2.1.2`，并更新版本命名标准**：版本号由 `4.2.0` 重设为 `2.1.2`；从本版起，**小改动只改第三位**（`2.1.2` → `2.1.3`），**大改动改第二位、第三位归零**（`2.1.2` → `2.2.0`），**第一位固定不动，除非用户明确要求**；
- 同步 `package.json`、`src/config.js` 的 `PLUGIN_VERSION`、README / INSTALL / docs/architecture 的版本说明，并更新 `scripts/check.js` 守卫（校验第一位为 `2` 与新规则关键字）；
- 53/53 测试通过，发布前检查全部通过。

---

## 4.2.0

- **对话模式回到「工作区」工作**：造形研究院模式（对话 / 工作流）的项目产物恢复到当前工作区的 `projects/<项目名>/`（`config.projectsDir` 相对工作区解析），不再写入母文件夹；`pd_image_generate` 的 `outputPath` 仍须位于项目目录内；
- **素材库与工作区是两个独立文件夹**：母文件夹只承载工作台产物（`workbench/`、归入项目的 `projects/<时间>_<项目名>/`）与素材库 `library/`；对话生图后，若母文件夹已设置且可访问，会把图片**复制一份**到 `<母文件夹>/library/chat/<项目名>/<相对路径>` 并登记为「对话备份」。两边各自独立保存，因此个别文件会重复（预期行为）；
- **母文件夹未设置 / 找不到时对话生图不再被阻断**：图片仍正常保存到工作区项目目录，只是跳过复制到素材库；工具返回 `backupStatus: 'not-set' | 'missing'` 与 `backupMessage` 提示、`backups: []`；工作台生成仍需母文件夹可用（文件写入母文件夹）；
- **工作台「归入项目」**改用母文件夹下的 `projects/<时间>_<项目名>/`（按时间 + 项目名分配并复用映射），与工作区项目目录相互独立；
- 界面与提示词：设置页显示当前工作区的对话项目目录，说明工作区与母文件夹的分工及重复文件原因；工作台提示语同步；
- 测试：更新对话生图用例为「原图落工作区、素材库为独立副本、内容一致且互不覆盖」，新增「母文件夹未设置时对话生图仅跳过备份」用例（53/53 通过）；
- 本次属中变动（目录归属调整）：`4.1.0` → `4.2.0`。

---

## 4.1.0

- **取消母文件夹默认路径，改为手动设置一次长期生效**：不再使用 `$DSH_HOME/design-form-institute` 作为默认输出目录，也移除 `config.libraryDir`；请在「设置 → 母文件夹（手动设置）」填写绝对路径并保存（如 `/root/design-output` 或 `D://design-output`），插件保存时自动创建该文件夹，之后每次启动都沿用 `settings.json` 里的路径；
- **路径找不到时如实提示重新指定**：已保存的母文件夹被删除、移动或不可写时，工作台 / 素材库 / 对话工具不会回退到任何默认位置，而是显示「找不到母文件夹」并提示到设置重新填写；`pd_image_generate` 返回 `LIBRARY_NOT_FOUND`（未设置时 `LIBRARY_NOT_SET`），图片工作台 `/generate` 返回 400；
- **设置文件与母文件夹解耦**：`settings.json` 固定存放在插件数据目录 `$DSH_HOME/design-form-institute/settings.json`（只放设置，不再存放任何生成文件），更换或清空母文件夹不会丢设置；
- **修复工作台接口 404**：DSH `webServer` 路由表以 `path` 为键，重复注册同一 path 会抛错；4.0.0 为 `/settings` 分别注册了 GET/POST 两条路由，导致 `/settings` 之后注册的 `/assets`、`/projects`、`/generate`、`/file` 全部未挂载（素材库报「请求失败（HTTP 404）」）。现每个 path 只注册一条路由，GET/POST 在处理器内按 method 分发（其它方法 405），并对单条注册失败做隔离；
- 工作台界面：头部显示母文件夹状态（未设置 / 找不到 / 当前路径），未就绪时在顶部、图片工作台、素材库与设置页给出明确提示与「去设置」入口，生成按钮在母文件夹未就绪时不再放行；
- 测试：新增「未设置母文件夹 → 手动保存生效 → 路径丢失提示」「每个 path 单路由注册 + 带查询串 GET /assets 200 + GET/POST 分发 + 405」等回归用例（52/52 通过）；
- 本次属中变动（母文件夹设置方式与设置存储位置变更 + 接口修复）：`4.0.0` → `4.1.0`。

---

## 4.0.0

- **新增左侧固定工作台「造形研究院」**（DSH 客户端插件，零构建、只依赖 react）：通过 `dsh.client` + `./client` 导出注册 `sidebar.panellist` 左侧入口、`main` 主面板与 `settings.section` 设置分区；可在「图片工作台」单独生图，也可切回对话用 S0–S9 流程干活，两者共用模型与素材库。
- **插件母文件夹**：新增 `config.libraryDir`（默认 `$DSH_HOME/design-form-institute`），所有生成文件统一落在这里：
  - `projects/<YYYYMMDD-HHmm>_<项目名>/`：每个项目一个子文件夹，以「时间_项目名」命名（首次创建时生成并持久化映射，同名复用）；
  - `workbench/<YYYYMMDD-HHmm>_<主题>/`：图片工作台独立生成的批次；
  - `library/`：素材库备份区（`index.json` + `workbench/` + `project/` + `chat/`）；对话 / 工作流通过 `pd_image_generate` 生成的文件会自动备份到 `library/chat/<项目文件夹>/` 并登记索引；
  - `settings.json`：工作台设置。
- **素材库（只读浏览）**：素材库页签展示全部生成文件（工作台 / 项目 / 对话备份），支持来源筛选、放大预览与元数据查看（时间、模型、比例、尺寸、提示词）；只读，不修改原文件。
- **图片工作台**：提示词、负向提示词、主题（命名批次文件夹）、归属（独立工作台或归入某个对话项目）、模型选择、比例（1:1 / 4:3 / 3:4 / 16:9 / 9:16）、分辨率（1K / 2K）、张数（1–4），生成结果即时预览。
- **设置页（默认喜好 + 生图模型 API 与优先级）**：默认比例 / 分辨率 / 张数 / 负向提示词 / 默认模型；可增删多个生图模型（名称、openai 或 custom、endpoint、apiKeyEnv、模型名、超时、启用），列表顺序即优先级（上移 / 下移），密钥只存环境变量名不存明文；修改后立即对工作台与对话中的 `pd_image_generate` 生效。
- **provider 增强**：支持按 `modelId` → 默认喜好 → 优先级 → 配置文件兜底选模型；仅返回图片 URL 的 provider 也会下载后落盘；多张图按 `-2`、`-3` 命名并逐张登记素材库；负向提示词对 openai 类型以「避免出现：…」追加。
- **新增工作台 HTTP API**（挂在 `ctx.webServer`，无 webServer 的 headless 环境自动跳过）：`GET /dsh-design-form-institute/api/{status,settings,assets,projects,file}`、`POST /dsh-design-form-institute/api/{settings,generate}`；POST 校验同源来源，文件读取限制在母文件夹内的图片。
- 新增模块：`client/client.js`、`src/library.js`、`src/settings.js`、`src/webapi.js`；新增测试 `tests/library.test.js`、`tests/settings.test.js`、`tests/webapi.test.js`、`tests/client.test.js`；`scripts/check.js` 增加客户端入口与槽位守卫。
- 按版本递增规则，本次为新增工作台与目录结构的大变动：`3.0.3` → `4.0.0`。

## 3.0.3

- **清理内部开发参考文档**：移除随包附带的内部需求规格副本，并清理 README 与历史条目中的对应引用说明；交付包仅保留使用、架构与验收文档。
- 插件功能、S0–S9 流程、中文显示名「造形研究院」、安装来源 `github:RaneVale/dsh-design-form-institute` 与 dshmarket 更新链路均保持不变。
- 按版本递增规则，本次为随包文档清理的小变动：`3.0.2` → `3.0.3`。

## 3.0.2

- **GitHub 用户名更新为 `RaneVale`**：仓库已随账号改名为 `RaneVale/dsh-design-form-institute`（旧地址 `Leonghuaping/dsh-design-form-institute` 由 GitHub 自动重定向）。
- 全部安装/更新命令、仓库链接、`raw.githubusercontent.com` 更新检测地址、`package.json` 的 `repository`/`homepage`/`bugs`、12 个 Schema `$id`、`cordis.patch.yml` 注释与全部文档中的用户名统一更新为 `RaneVale`：
  ```sh
  github:RaneVale/dsh-design-form-institute
  ```
- 已按此来源安装的用户无需重装：GitHub 重定向与 `dshmarket` 更新链路保持可用；新用户请直接使用上面的新地址。
- 按版本递增规则，本次为来源地址小变动：`3.0.1` → `3.0.2`。

## 3.0.1

- **界面显示名恢复为中文「造形研究院」**：`locale/zh.json` 的 `meta.title` 改回「造形研究院」，中文界面（插件管理 / 设置页、Agent 预设列表）显示中文名，方便阅读与操作；`locale/en.json` 的 `meta.title` 保持 `dsh-Design Form Institute` 供英文界面使用。Agent 预设 `config.name` 恢复为「造形研究院」，系统提示词首行、图标 `aria-label`、`package.json` 描述、README / INSTALL / 架构文档同步。
- **插件文案以中文为主**：界面名称、预设描述、persona、技能说明、文档均以中文表述，仅在包名、`pd_*` 工具名、`provider`、DSH 等必要技术标识处保留英文。
- 技术标识保持不变：技术包名 / DSH bundle specifier / GitHub 仓库名为 `dsh-design-form-institute`（英文名 `dsh-Design Form Institute`）；预设 `config.id: design-form-institute`，patch 行 `preset-design-form-institute`；`pd_*` 工具前缀与 11 个技能名不变。
- `scripts/check.js` 与 `tests/locale.test.js` 守卫更新为双向校验：中文界面必须为「造形研究院」，英文界面必须为 `dsh-Design Form Institute`。
- 按版本递增规则，本次为界面显示名与文案语言的小变动：`3.0.0` → `3.0.1`。

## 3.0.0

- **全局品牌与包名统一为 `dsh-Design Form Institute`**：所有名称从旧包名/旧中文名/旧预设名统一改为新品牌，命名规范如下：
  - 技术包名（`package.json` `name`、DSH bundle specifier、`cordis.patch.yml` bundle 行 `id`/`name`、`createRequire` 解析路径、Schema `$id`、GitHub 仓库名）：`dsh-design-form-institute`（npm 包名与 GitHub 仓库名强制小写 kebab-case，不允许大写与空格）；
  - 展示名称（`locale/zh.json` 与 `locale/en.json` 的 `meta.title`、Agent 预设 `config.name`、系统提示词首行、图标 `aria-label`、README 标题）：`dsh-Design Form Institute`（严格保留 `dsh-` 前缀与 `Design Form Institute` 的大小写写法，含空格）；
  - Agent 预设技术 id：`product-design-expert` → `design-form-institute`，patch 行 id：`preset-product-design-expert` → `preset-design-form-institute`；
  - 本地工作区目录名同步为 `dsh-design-form-institute`；`pd_*` 工具前缀与 11 个技能名保持不变。
- **GitHub 仓库同步改名为 `Leonghuaping/dsh-design-form-institute`**（当时用户名；3.0.2 起随账号改名迁移至 `RaneVale/dsh-design-form-institute`）：新安装/更新命令为 `dsh plugin --profile web add github:RaneVale/dsh-design-form-institute`；旧仓库名由 GitHub 自动重定向，旧安装来源仍可解析到新版，建议重新 `remove` + `add` 迁移到新来源。
- 同步更新 `package.json`、`cordis.patch.yml`、`locale/*.json`、`icon.svg`、`index.js`、`src/config.js`、`src/prompt.js`、`schemas/*.json`、`LICENSE`、`scripts/check.js`、`tests/*` 与全部文档。
- 按版本递增规则，本次为包名/仓库名/预设 id 全量变更，属破坏性大变动：`2.0.1` → `3.0.0`。

## 2.0.1

- **Agent 预设显示名同步为「造形研究院」**：`cordis.patch.yml` 中预设 `config.name` 由「产品设计专家模式」改为「造形研究院」，与插件中文显示名（`locale/zh.json` 的 `meta.title`）保持一致；在「设置 → Agent 预设 → 自定义」中直接选「造形研究院」即可启用完整 S0–S9 流程。
- 预设技术标识 `config.id: product-design-expert` 与 patch 行 `preset-product-design-expert` 保持不变，不影响既有配置引用与 dshmarket 更新链路。
- 同步更新 `locale/zh.json`、`locale/en.json`、`src/prompt.js`、`index.js`、`README.md`、`INSTALL.md`、`docs/architecture.md` 中的名称表述，以及 `scripts/check.js`、`tests/preset.test.js`、`tests/locale.test.js` 守卫。
- 按版本递增规则，本次为显示名称小变动：`2.0.0` → `2.0.1`。

## 2.0.0

- **中文显示名「造形研究院」**：按 DSH 0.3.0 规范新增 `locale/zh.json`（`meta.title: 造形研究院`）、`locale/en.json`（作为本地化资源读取锚点）与 `icon.svg`，并在 `package.json` 导出 `./locale/*.json`、`./icon` 与 `icon` 字段。安装后在「插件管理 / 设置 → 插件」中显示中文名「造形研究院」与中文说明，不再显示英文包名。
- **DSH 兼容下限提升至 `>=0.3.0-rc.1`**：覆盖 `0.3.0-rc.1`、`0.3.0-rc.3`、正式版及所有更高版本，无上限；已核对 0.3.0-rc.3 标准模式的全部预设组合项与 `dsh-agent-preset`、`dsh-skill-filesystem` 等核心服务仍一致。
- 「产品设计专家模式」Agent 预设名称保持不变，persona 与描述中补充「造形研究院」品牌归属；系统提示词首行同步显示。
- 新增 `tests/locale.test.js` 与 `scripts/check.js` 展示元数据守卫；`tests/compatibility.test.js` 更新为 0.3.0 兼容性矩阵。
- 按版本递增规则，本次放弃 0.2.2 兼容属破坏性大变动：`1.1.0` → `2.0.0`。

## 1.1.0

- 新增「产品设计专家模式」Agent 预设（`cordis.patch.yml` 声明 `@deepseek-ai/dsh-agent-preset`，id `product-design-expert`）：在 DSH 设置 → Agent 预设中选中后，新会话自动加载完整 S0–S9 产品设计流程、工具与 11 个技能，避免无模式约束时跑偏。
- 预设继承标准模式的 persona/工具/委托/压缩组合，并挂载本插件随包 `skills/` 目录；persona 固化三道门、P1–P8、provider 诚实性约束。
- 优化 `src/prompt.js`：加入「模式契约」，非专家模式只提供 `pd_*` 工具、不自动触发设计流程；专家模式先等待项目发布卡，不凭空编造项目。
- 明确 dshmarket 更新通道：手动安装使用 `github:Leonghuaping/dsh-product-design-workflow`（当时用户名，无 commit 锁定；后续随仓库/用户名改名，当前地址见 3.0.2），dshmarket 按远端 `package.json` 版本检测并在已安装页一键更新；新增 `tests/preset.test.js` 与 `scripts/check.js` 预设结构守卫。
- 按版本递增规则，本次为中变动：`1.0.1` → `1.1.0`。

## 1.0.1

- 明确并固化版本递增规则：每次修改都升版，小变动改末位、中变动改小数点后第一位、大变动改小数点前第一位，起始 `1.0.0`。
- `scripts/check.js` 增加守卫：校验 `CHANGELOG.md` 含当前版本条目及递增规则说明，防止改版漏记。
- 同步 `package.json`、`src/config.js`、`README.md`、`INSTALL.md`、`docs/architecture.md` 的版本号至 `1.0.1`。

## 1.0.0

- 实现 S0–S9 全流程、门 A/B/C、双门盲评、自动返工与定稿归档。
- 16 个 `pd_*` 确定性工具、11 个 `SKILL.md`、4 段工作流脚本、8 个子代理角色、12 个 JSON Schema。
- 纯 ESM JavaScript、零构建步骤、零第三方运行时依赖，支持 `dsh plugin add github:...` 直接安装。
- `package.json` / 系统提示词首行显示插件版本 `1.0.0`。
