# 造形研究院（dsh-Design Form Institute）

**简体中文** · [English](./README.en.md)

**造形研究院（dsh-Design Form Institute）· 产品设计全流程插件 for DeepSeek Harness（DSH）** — 覆盖 S0–S9 全阶段、三道门与双门盲评的自动化设计工作流。

项目发起人只需输入「项目名 + 产品形态 + 意向」，工作流自动完成 **项目审视 → 风格定位 → 方向发散 → 效果图 → 内部双门盲评 → 自动返工 → 方案评审 → 修改定稿 → 交付归档**（S0–S9），发起人仅在 **门 A / 门 B / 门 C** 介入。

> **纯 ESM JavaScript · 零构建步骤 · 零第三方运行时依赖** — 从 GitHub 直接安装无需 `allowBuilds` 授权。

**插件版本：`2.4.0`** · **DSH 兼容性：`>=0.3.0-rc.1`（含 0.4.x，0.3.0 及以上全部版本）** · **显示名称：造形研究院（中文界面）/ dsh-Design Form Institute（英文界面）**

---

## 显示名称「造形研究院」

DSH 0.3.0 起，插件管理 / 设置页读取 bundle 导出的本地化元数据，而不是直接显示技术包名。本插件随包提供：

| 文件 | 作用 |
|---|---|
| `locale/zh.json` | `meta.title: 造形研究院` + 中文 `meta.description`，中文界面显示「造形研究院」 |
| `locale/en.json` | `meta.title: dsh-Design Form Institute` + 英文说明；DSH 0.3.0 的 `readPluginMeta` 以 `locale/en.json` 为读取锚点，不可省略 |
| `icon.svg` | 无文字、自包含图标（≤ 256 KiB），在浅色/深色主题下均可辨认 |
| `package.json` | 导出 `./locale/*.json`、`./icon`，声明顶层 `icon` 字段，并把上述文件纳入 `files` |

这些信息在**不激活插件代码**的情况下读取，安装后即可在插件详情与设置页看到中文名「造形研究院」（英文界面显示 `dsh-Design Form Institute`）。技术包名为 `dsh-design-form-institute`（npm 包名强制小写 kebab-case，是 DSH bundle specifier 与 dshmarket 更新链路的标识）；**Agent 预设显示名为「造形研究院」**（技术 id 为 `design-form-institute`）。整套界面与文案以中文为主，仅包名、工具名、provider 等必要技术标识保留英文。

## 工作台（左侧固定入口「造形研究院」）

安装后，DSH 左侧栏固定位置会出现 **「造形研究院」** 入口（未出现时刷新页面或重启 DSH 一次）。点开即进入工作台，三个页签：

| 页签 | 能做什么 |
|---|---|
| **图片工作台** | 填提示词 / 负向提示词 / 主题，选**生图来源**（自带 API 或已安装插件的生图工具）、模型、比例（1:1、4:3、3:4、16:9、9:16）、分辨率（1K / 2K）、张数（1–4），点「开始生成」即可出图；「归属」可选「独立工作台」或某个对话项目，归入项目时图片同时进入该项目文件夹 |
| **素材库** | 只读浏览素材库中已登记的图片：工作台独立生成（workbench）、归入项目（project）、对话备份（chat，复制自工作区）三类，可按来源筛选、点开大图看元数据（时间、模型、比例、尺寸、提示词） |
| **设置** | 母文件夹路径、默认喜好、**生图来源与优先级**（自带 API / 已安装插件生图工具，自动扫描或手动填写工具名）、生图模型 API 列表与优先级（密钥只填环境变量名） |

**两种干活方式，共用同一套生图来源与素材库**
- **对话方式**：在会话中选择「造形研究院」Agent 预设，按 S0–S9 走完整设计流程；项目产物保存在**当前工作区的 `projects/<项目名>/`**，`pd_image_generate` 生成的图落在工作区的 `05_效果图/`；若母文件夹可用，会**复制一份**到素材库（标记「对话备份」）。
- **工作台方式**：直接在「图片工作台」出图，不依赖对话；文件保存在母文件夹（`workbench/<时间>_<主题>/`，或归入项目时的 `projects/<时间>_<项目名>/`）并登记到素材库（标记「工作台」或「项目」）。

### 母文件夹与目录结构

这里有两个**相互独立的文件夹**：

- **工作区（当前对话所在的工作目录）**：造形研究院模式（对话 / 工作流）在这里干活，项目产物保存在 `<工作区>/projects/<项目名>/`。
- **母文件夹（素材库所在位置）**：图片工作台、素材库与设置使用。母文件夹**没有默认路径**：首次使用请到工作台「设置 → 母文件夹（手动设置）」填写一个绝对路径并保存（如 `/root/design-output` 或 `D:\design-output`），插件会在保存时自动创建该文件夹；设置一次后长期生效，直到你主动修改；若该路径找不到（被删除 / 移动 / 不可写），工作台会提示重新指定，不会回退到任何默认位置。

```text
$DSH_HOME/design-form-institute/settings.json   插件设置（母文件夹路径 + 默认喜好 + 生图模型列表；与母文件夹分开存放）
```

**工作区（对话模式）结构：**

```text
<当前工作区>/
└── projects/
    └── <项目名>/                      造形研究院模式的项目产物（00_项目卡.md … 11_项目纪要.md）
        └── 05_效果图/…                对话 / 工作流生成的效果图（原图）
```

**母文件夹（工作台 + 素材库）结构：**

```text
<母文件夹>/
├── projects/
│   └── 20261223-1820_Aurora/          工作台归入项目时的项目子文件夹：<YYYYMMDD-HHmm>_<项目名>
│       └── 05_效果图/…                工作台归入项目生成的效果图
├── workbench/
│   └── 20261223-1830_台灯探索/        图片工作台独立生成的批次：<时间>_<主题>
└── library/                           素材库（独立文件夹，存副本 + index.json 索引）
    ├── index.json
    ├── workbench/<批次>/…             工作台生成文件的副本
    ├── project/<项目文件夹>/…         工作台归入项目时的副本
    └── chat/<项目名>/…                对话生图后从工作区复制过来的备份副本
```

> - 对话生图时，图片原图写到工作区项目目录，同时**复制一份**到 `<母文件夹>/library/chat/<项目名>/…` 并登记为「对话备份」。工作区和素材库是两个独立文件夹，所以同一个文件会在两边各有一份（个别文件重复属于预期行为，互不影响）。
> - 若母文件夹尚未设置或路径找不到，对话生图仍正常保存到工作区，只是跳过复制到素材库；工具结果会返回 `backupStatus`（`not-set` / `missing`）与提示文字。
> - 工作台归入项目时的项目文件夹以「时间_项目名」命名（如 `20261223-1820_Aurora`），首次创建时记录映射，之后同名项目复用同一文件夹。

### 设置、生图来源与优先级

- **生图来源**可选两类：`builtin`（造形研究院自带 API）与 `plugin`（**已安装插件注册的生图工具**，例如你已安装的某个生图插件）。工作台「设置 → 生图来源与优先级」会自动扫描 DSH 里已注册的工具，列出候选生图工具，点一下即可添加；若某个工具未被自动识别，也可手动填写工具名添加。
- 来源选择顺序：**本次指定来源（`sourceId`）→ 默认来源 → 启用来源中排在最前面**。列表顺序即优先级（上移 / 下移调整），并可选「某个来源失败时自动尝试下一个」。插件工具的密钥由该插件自身管理，工作台只保存工具名，不保存任何插件密钥。
- 插件工具适配：按目标工具的参数 schema 自动映射 `prompt` / 负向词 / 尺寸 / 比例 / 张数 / 输出路径 / 种子，并从其返回结果中提取本地路径、data URL、base64、图片链接或 Markdown 图片，统一落盘并登记到素材库；若工具缺少必需参数或执行失败，会如实报错并按设置回退到下一个来源。
- **内置来源的模型选择顺序**：**本次指定模型 → 设置里的默认模型 → 启用模型中优先级最高（数字最小）→ 配置文件 `providers.imageGenerate` 兜底**。
- 设置页可维护任意多个生图模型：显示名称、接口类型（`openai` 兼容 `/v1/images/generations` 或 `custom` 自定义 HTTP 服务）、endpoint、`apiKeyEnv`（密钥所在环境变量名）、模型名、超时、启用开关；「上移 / 下移」即调整优先级。
- 密钥**不写入** `settings.json`，运行时从环境变量读取；未配置或缺少环境变量时接口如实返回 `PROVIDER_NOT_CONFIGURED` / `PROVIDER_KEY_MISSING`，不会伪造图片。
- 修改设置后立即对图片工作台与对话中的 `pd_image_generate` 生效（无需重启）。
- 直接改配置文件也可以：`cordis.patch.yml` 的 `providers.imageGenerate` 仍作为兜底模型生效。

## 版本与 DSH 兼容性

**设计基线：按 DSH 0.4 规范设计，运行时兼容 `0.3.0-rc.1` 及以上所有版本（含 0.4.x，不设上限）。**

| 字段 | 取值 | 说明 |
|---|---|---|
| `version` | `2.4.0` | 插件自身 SemVer，与 DSH 版本无关，用于升级、tarball 文件名与 GitHub tag |
| `engines.dsh` | `>=0.3.0-rc.1` | DSH 运行时版本下限；无上限，覆盖 0.4.x 及后续版本 |
| `engines.node` | `>=18` | Node.js 最低版本 |
| `peerDependencies["@deepseek-ai/dsh*"]` | 不声明 | 避免与 `engines.dsh` 形成双重约束 |

**为什么下限写 `>=0.3.0-rc.1` 而不是 `>=0.3.0`？**
按 SemVer，`0.3.0-rc.1 < 0.3.0`，写 `>=0.3.0` 会把 0.3.0 的预发布版排除在外；`>=0.3.0-rc.1` 同时覆盖 `0.3.0-rc.1`、`0.3.0-rc.3`、`0.3.0` 正式版、`0.4.0-rc.1`、`0.4.0-rc.2` 及所有更高版本。DSH 在 `engines.dsh` 不满足时会跳过整个组合包（列入 `skippedBundles`），除非用户在 `compatibility.json` 做精确版本豁免。

**DSH 0.4 兼容要点（v2.3.0）**
- 已从「造形研究院」Agent 预设中移除 DSH 0.4 删除的 `@deepseek-ai/dsh-workflow-ptc`、`@deepseek-ai/dsh-tool-workflow` 与仅供其使用的 `workflowEngine` 隔离组；子代理委派行直接平铺，与 0.4 标准预设一致；
- 跨插件生图发现同时兼容 0.3 的 `visible()`/`registered()` 与 0.4 `ToolRegistry` 的 `getAll()`/`get()`；
- 客户端槽位（`sidebar.panellist` / `main` / `settings.section`）、`webServer.register`、`ctx.systemPrompt.section` 与 `ctx.tools.register` 在 0.4 保持稳定，未使用 `ctx.on()` 布尔简写或点号关联服务键。

**兼容性承诺（每次迭代遵守）**
- 新功能按最新 DSH 官方文档设计，只依赖稳定核心服务（`ctx.tools.register`、`ctx.systemPrompt.section`、`ctx.webServer.register`、内置 `ask_user_question` 与 `subagent`）；
- 不 import `@deepseek-ai/dsh*` 内部实现，不设定 `engines.dsh` 上限，因此 DSH 升级不会锁死本插件；
- 若未来必须使用更高版本才有的能力，须带降级分支，使 `0.3.0-rc.1` 仍可完整运行；只有确实要放弃 `0.3.0` 时才提高下限，并以插件第二位版本升级 + `CHANGELOG.md` 说明。

**版本递增规则（每次修改必升版）**：小改动**只改第三位**（`2.1.2` → `2.1.3`），大改动**改第二位、第三位归零**（`2.1.2` → `2.2.0`），**第一位固定不动，除非用户明确要求**。每次改动都要同步 `package.json` 的 `version`、`src/config.js` 的 `PLUGIN_VERSION`、[CHANGELOG.md](./CHANGELOG.md) 条目，推送 `main` 并打 `v<version>` tag 与 Release；`npm run check` 会校验版本一致性、第一位不被误改、CHANGELOG 条目与兼容性矩阵。

---

## 一键安装

### 别人从 GitHub 安装（推荐，分享给他人）

```sh
# 仓库地址：https://github.com/RaneVale/dsh-design-form-institute
dsh plugin --profile web add github:RaneVale/dsh-design-form-institute
```

可锁定 commit 保证可复现：

```sh
dsh plugin --profile web add github:RaneVale/dsh-design-form-institute#<commit-sha>
```

> **从旧包名迁移（v2.x → v3.x）**：技术包名与仓库名已改为 `dsh-design-form-institute`（英文名 `dsh-Design Form Institute`，预设 id `design-form-institute`），界面中文显示名保持「造形研究院」。旧仓库 `Leonghuaping/dsh-product-design-workflow`（账号改名后为 `RaneVale/dsh-product-design-workflow`）由 GitHub 自动重定向到新仓库，旧安装来源仍可解析到新版；建议执行：
>
> ```sh
> dsh plugin --profile web remove dsh-product-design-workflow
> dsh plugin --profile web add github:RaneVale/dsh-design-form-institute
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

## 开启「造形研究院」Agent 预设（推荐）

安装后，插件会在 `cordis.patch.yml` 中声明一个 Agent 预设（`@deepseek-ai/dsh-agent-preset`，id `design-form-institute`）：

1. 打开 **设置 → Agent 预设 → 自定义**，找到 **「造形研究院」**；
2. 选中它并新建会话（已有非空会话不能切换预设，需新建空白会话）；
3. 在该模式下发布项目，Agent 会自动按 S0–S9 全流程执行，无需再手动提醒它用哪个插件、按什么顺序走。

该模式包含标准模式的完整工具面（文件、终端、检索、子代理、工作流、问答、技能等），并额外固化了本插件的 persona 与 11 个技能目录；未开启该模式时，本插件只提供 `pd_*` 确定性工具，不会把日常编码或问答误当成设计项目。

## 使用方法

开启「造形研究院」预设后，在 DSH 会话中说：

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
dsh plugin --profile web add github:RaneVale/dsh-design-form-institute
```

工作原理：`dshmarket` 对 `github:` 安装读取远端 `raw.githubusercontent.com/RaneVale/dsh-design-form-institute/HEAD/package.json` 的 `version`，与本地已装版本比对；本插件每次修改都按 SemVer 升版并打 `v<version>` tag，因此每次发版都会触发更新提示。点击「更新」后市场执行「移除旧版 → 安装新版 → 重启 DSH」。

注意：
- **不要**加 `#<commit>` / `#<tag>` 锁定（锁定后按固定 ref 判定，不会跟随主线更新）；
- **不要**用 `./` 本地路径安装长期使用的版本（会被市场标为 linked，不提供在线更新）；
- 本包纯 ESM、无构建脚本，市场更新无需 `allowBuilds` 授权。

## 配置图像生成 / VLM / 检索 provider

生图来源推荐在**工作台 → 设置 → 生图来源与优先级**里选择：可以直接选用已安装插件的生图工具，也可以配置造形研究院自带模型 API（支持多模型与优先级，存到 `$DSH_HOME/design-form-institute/settings.json`）；也可以继续用下面的配置文件方式，它作为内置兜底模型生效。默认 `type: none`，未配置时工具会如实返回 `SOURCE_NOT_CONFIGURED` / `PROVIDER_NOT_CONFIGURED`，**不伪造图片、评分或调研来源**。
在 profile 的 `cordis.patch.yml`（或本包 patch 的 config 覆盖）中配置：

```yaml
- id: dsh-design-form-institute
  name: dsh-design-form-institute
  config:
    projectsDir: projects     # 工作区内的对话项目目录（相对当前工作区解析，即 <工作区>/projects；工作台母文件夹在 设置 里手动指定）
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
├── cordis.patch.yml          DSH bundle patch（bundle + 造形研究院 preset 两行）
├── locale/zh.json            中文显示名「造形研究院」与说明
├── locale/en.json            英文显示名（DSH 0.3.0 本地化资源锚点）
├── icon.svg                  插件图标
├── package.json              dsh.bundle + dsh.client manifest
├── client/client.js          工作台界面（左侧固定入口 / 图片工作台 / 素材库 / 设置，零构建）
├── src/                      确定性规则、状态、provider、工具、技能注入、提示词、
│                             母文件夹与素材库(library)、设置与模型优先级(settings)、生图来源路由(image-router)、工作台 API(webapi)
├── skills/                   11 个 SKILL.md（项目审视、简报、DNA、草图、DFM、审美、报告、修改单、提案、交接、门禁）
├── workflows/                S0–S9 四段工作流脚本
├── subagents/                8 个角色定义（含盲评边界与模型路由）
├── schemas/                  12 个 JSON Schema（§10.3 实现契约）
├── presets/                  可选能力检查片段
├── docs/                     架构说明与验收映射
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

## 文档规范（硬性条件）

1. 插件说明必须同时维护中英文两版：`README.md`（中文）与 `README.en.md`（纯英文）。
2. 中文是主要语言，`README.md` 为仓库默认首先展示的版本。
3. 两版顶部必须提供互相切换的链接；进入 `README.en.md` 后只看到英文内容，不混入中文正文。
4. 两版章节结构、安装 / CLI 命令与校验脚本保持一致，不得只更新其中一版。
5. 以上由 `npm test` 中的 `tests/bilingual-docs.test.js` 强制校验，违反任意一条即测试失败。
