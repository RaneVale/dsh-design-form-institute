# 安装与排障指南

## 前置条件

- 已安装 DSH CLI（`dsh`）与 Node.js ≥ 18；
- 已有一个可启动的 profile（默认 `web`、`headless`，或自建 `demo`）；
- **DSH 版本：`>=0.3.0-rc.1`（即 0.3.0 及以上，含 0.4.x 与 0.3.0-rc.1 预发布版，无上限）**。插件 `version: 2.4.0` 是插件自身版本；`engines.dsh` 只声明兼容下限，按 DSH 0.4 规范设计且向下兼容 0.3.0-rc.1。安装后在插件管理 / 设置页显示中文名 **「造形研究院」**（由 `locale/zh.json` 的 `meta.title` 提供；英文界面显示 `dsh-Design Form Institute`）。

查看现有 profile 与配置层：

```sh
dsh --profile web --dump-config
```

## 方式一：GitHub 安装（分享给他人 / 自己另一台机器）

1. 把本仓库推送到你的 GitHub（仓库名建议 `dsh-design-form-institute`）。
2. 执行：

```sh
dsh plugin --profile web add github:RaneVale/dsh-design-form-institute
```

3. 验证与启动：

```sh
dsh --profile web --dump-config   # 查看 "# == dsh-design-form-institute" 层
dsh --profile web
```

4. 在 **插件管理 / 设置 → 插件** 中即可看到中文名 **「造形研究院」** 与图标；
5. **左侧栏固定位置出现「造形研究院」工作台入口**（没有时刷新页面或重启 DSH 一次），点开即进入「图片工作台 / 素材库 / 设置」；设置弹窗左侧也会多一个「造形研究院」分区；
6. 打开 **设置 → Agent 预设 → 自定义**，选中 **「造形研究院」** 并新建会话；此时 11 个技能、16 个 `pd_*` 工具与 S0–S9 流程会自动启用。

> 工作台界面由 `package.json` 的 `dsh.client`（`platform: web`，依赖 `@deepseek-ai/dsh-client-ui-settings`）与 `./client` 导出提供；工作台数据接口挂在 DSH `webServer` 上（`/dsh-design-form-institute/api/*`），无 `webServer` 的 headless profile 只会加载工具与技能，不报错。

**为什么不需要 `allowBuilds`？**
DSH 官方说明：`dsh plugin add github:...` 只拉取源码、不执行 `build`。本包全部为原生 ESM JavaScript，无 TypeScript 编译、无 `prepare` 脚本、无第三方依赖，安装即可加载。若你改成 TypeScript 源码分发，则必须自行提供自包含 `prepare` 脚本并让用户授权构建。

**不要锁定 commit 或 tag**：`github:RaneVale/dsh-design-form-institute` 不带 `#` 后缀时，`dshmarket` 才能按远端 `package.json` 版本检测并在「已安装」页一键更新。若需临时复现某个提交，可用 `#<40位sha>`，但锁定后不会跟随主线更新。

### 在 dshmarket 中更新（手动安装后同样支持）

`dshmarket` 对本插件的 `github:` 安装按 `raw.githubusercontent.com/RaneVale/dsh-design-form-institute/HEAD/package.json` 的 `version` 与本地已装版本比对。每次发版升版后，在 **插件市场 → 已安装** 点「更新」即可（执行移除旧版 → 安装新版 → 重启 DSH）。手动点更新不需要重新执行 `dsh plugin add`；如需手动更新，先 `remove` 再 `add` 同一条 `github:` 命令。

本地 `./` 路径安装与 tarball 离线安装会被市场标记为 linked / archive，不提供在线更新。

## 方式二：本地 checkout 安装（本人开发调试）

```sh
cd /path/to/dsh-design-form-institute
dsh plugin --profile web add ./
dsh --profile web --dump-config
dsh --profile web
```

修改源码后重启 DSH 会话生效（链接安装会指向本地目录）。

## 方式三：tarball 离线安装

```sh
npm pack                                         # 生成 dsh-design-form-institute-2.4.0.tgz
dsh plugin --profile web add ./dsh-design-form-institute-2.4.0.tgz
```

## 方式四：DSH Desktop 的 `desktop` profile

DSH 架构规定：公开 CLI 不管理 Desktop profile（`~/.dsh/profiles/desktop`）。
可选做法：

- 用 Desktop 应用内的插件管理入口安装 GitHub 仓库；
- 或运行 CLI profile：`dsh --profile web`（与本插件完全兼容，且可用 `dsh plugin add` 管理）。

不建议手工编辑 `desktop/package.json` 与 `pnpm-lock.yaml`，以免与 Desktop 应用冲突。

## 覆盖配置

在 profile 自己的 `cordis.patch.yml` 中用相同 `id` + `name` 覆盖默认配置（patch 替换整份 config，不是深度合并，需重述要保留的键）：

```yaml
- id: dsh-design-form-institute
  name: dsh-design-form-institute
  config:
    projectsDir: projects
    installSkillsToHome: true
    promptOrder: 118
    defaultScope: auto
    directionsPerRun: 3
    strengthsPerDirection: 2
    maxAutoReworkRounds: 2
    maxRevisionRounds: 2
    maxGateAQuestions: 3
    maxImages: 24
    maxSubagents: 60
    maxTotalReworkRounds: 4
    maxParallelAgents: 3
    providers:
      imageGenerate: { type: none, endpoint: '', apiKeyEnv: '', model: '', timeoutMs: 120000 }
      vlmAnalyze: { type: none, endpoint: '', apiKeyEnv: '', model: '', timeoutMs: 90000 }
      webResearch: { type: none, endpoint: '', apiKeyEnv: '', model: '', timeoutMs: 30000 }
```

## 卸载

```sh
dsh plugin --profile web remove dsh-design-form-institute
```

技能文件默认安装到 `$DSH_HOME/skills/<name>/SKILL.md`（只新增不覆盖）；卸载插件不会删除这些文件，如需清理请手动删除本插件安装的 11 个技能目录，或安装前设 `installSkillsToHome: false` 仅使用内存注册。

## 常见问题

| 现象 | 原因与处理 |
|---|---|
| `--dump-config` 看不到本插件层 | 确认 `package.json` 的 `dsh.bundle.patch` 存在；重新执行 `dsh plugin add`；检查 profile 名称是否一致 |
| 技能列表里没有 11 个技能 | 检查 `$DSH_HOME/skills/` 下是否有 `<name>/SKILL.md`；确认当前 profile 使用 standard preset（含 `skill-filesystem` 与 `tool-skill`）；查看日志中 `skill file ... ignored` |
| `pd_image_generate` 返回 `SOURCE_NOT_CONFIGURED` / `PROVIDER_NOT_CONFIGURED` | 到「设置 → 生图来源与优先级」添加一个已安装插件的生图工具，或按上文配置自带 provider 与 `apiKeyEnv` 环境变量；未配置时插件不会伪造图片 |
| `pd_vlm_analyze` 返回 `PROVIDER_NOT_CONFIGURED` | 评审官必须能看图（§10.4），请配置支持图像输入的 VLM provider |
| `ask_user_question` 不可用 | 该工具由 DSH 核心 `dsh-tool-ask-user` 提供；检查 preset 是否挂载；且只有根 agent 可调用，子代理调用会被 DSH 拒绝 |
| 升级 DSH 0.4 后「造形研究院」预设加载失败 / 新建会话报错 | DSH 0.4 已移除 `workflow` / `Ralph` 工具与 `workflowEngine` 隔离；请升级本插件到 `2.3.0` 及以上（已移除失效预设行），重启 DSH 或刷新设置页后重试 |
| `subagent` 工具不可用 | 检查 `dsh --profile <name> --dump-config` 是否有 `tool-subagent`；参照 `presets/product-design.cordis.yml` 补齐（DSH 0.4 起子任务委派统一用 subagent） |
| dshmarket 不显示更新 | 确认安装来源是 `github:RaneVale/dsh-design-form-institute`（无 `#commit` 锁定），不是 `./` 本地路径或 tarball；清理市场的更新检测缓存（30 分钟 TTL）后重试 |
| 设置 → Agent 预设里没有「造形研究院」预设 | 确认 `cordis.patch.yml` 的第二行 `preset-design-form-institute` 已加载（`dsh --profile <name> --dump-config` 应看到 `# == preset-design-form-institute`）；刷新设置页；新建会话才能选用新预设 |
| 左侧栏没有「造形研究院」工作台入口 | 确认 DSH 为 0.3.0 及以上、`package.json` 里有 `dsh.client.platform: "web"` 与 `exports["./client"]`，且 `client/` 已随包安装；刷新页面或重启 DSH；插件管理里确认插件已启用 |
| 工作台页提示「无法连接工作台服务」或接口 404 | 工作台 API 挂在 DSH `webServer` 的 `/dsh-design-form-institute/api/*`；headless / 无 webServer 的 profile 不提供界面接口，请改用 `dsh web` 或桌面端；反向代理若改写了路径前缀，请改为同源直连。4.0.0 曾因 `/settings` 重复注册路由导致 `/assets` 等接口 404，升级到 4.1.0 及以上即可修复 |
| 图片工作台生成报 `PROVIDER_NOT_CONFIGURED` / `SOURCE_NOT_CONFIGURED` | 到「设置 → 生图来源与优先级」选择已安装插件的生图工具，或新增自带生图模型（名称 / 类型 / endpoint / apiKeyEnv / 模型名）并保存；或配置 `providers.imageGenerate` 兜底 |
| 想用已安装插件（如插件 A）生图 | 到「设置 → 生图来源与优先级」点击「重新扫描」，在已扫描到的插件生图工具中点击「+ 工具名」添加并保存；未自动识别时可手动填写该插件注册的工具名。之后在「图片工作台 → 生图来源」或对话 `pd_image_generate` 的 `sourceId` 中即可选择；插件密钥由插件自身管理 |
| 调用插件生图报 `PLUGIN_TOOL_NOT_FOUND` / `PLUGIN_TOOL_INCOMPATIBLE` / `PLUGIN_NO_IMAGE` | 分别是工具名不存在（确认插件已安装启用）、目标工具缺少必需参数（换一个来源或检查参数）、工具返回结果中没有可识别的图片（路径 / data URL / base64 / 链接）；可开启「某个来源失败时自动尝试下一个」 |
| 生成报 `PROVIDER_KEY_MISSING` | 设置里写的 `apiKeyEnv` 环境变量未在 DSH 运行环境中设置；设置后重启 DSH |
| 生成成功但素材库看不到 | 点素材库页签右上角「刷新」；确认母文件夹有写入权限；素材索引在 `<母文件夹>/library/index.json` |
| 母文件夹在哪 / 想换位置 | 没有默认路径：在「造形研究院 → 设置 → 母文件夹（手动设置）」填写绝对路径并保存，只设一次长期生效；换位置直接改路径再保存即可（旧文件不会自动搬迁）。设置存在 `$DSH_HOME/design-form-institute/settings.json` |
| 提示「找不到母文件夹」/「尚未设置母文件夹」 | 已保存的母文件夹被删除、移动或不可写（如挂载盘未就绪），或从未设置；到「设置」重新填写一个存在的路径并保存，插件会自动创建文件夹。此状态下「图片工作台」无法生成（返回 `LIBRARY_NOT_FOUND` / `LIBRARY_NOT_SET`）；对话模式 `pd_image_generate` 仍会把图片存到当前工作区的项目目录，只是跳过复制到素材库，并在结果里返回 `backupStatus` 提示，不会回退到任何默认目录 |
| 素材库里的图和对话生成的图重复 | 正常现象：对话模式在工作区 `projects/<项目名>/` 里工作，素材库是母文件夹下的独立文件夹；对话生图后会把图片复制一份到 `library/chat/<项目名>/`，所以两边各有一份相同文件 |
| 保存母文件夹报 `INVALID_LIBRARY_DIR` | 路径必须是绝对路径（`/root/...` 或 `D://...`），且插件进程有权限创建 / 写入该目录 |
| 安装后报 `engines.dsh` 不满足 | 本包要求 DSH `>=0.3.0-rc.1`；请升级 DSH 到 0.3.0-rc.1 及以上。若确需在更低版本运行，可在该 profile 的 `compatibility.json` 中授予精确版本豁免（0.2.x 未提供中文显示名元数据，需自行承担兼容风险） |
| `--dump-config` 中看不到本插件层但安装成功 | 检查 `skippedBundles` 报告：DSH 版本低于 `0.3.0-rc.1`，或 profile 中其他 bundle 的约束不满足时整层会被跳过 |
| 插件列表显示 `dsh-design-form-institute` 而非「造形研究院」 | 确认 DSH 为 0.3.0 及以上，且 `locale/zh.json`、`locale/en.json`、`icon.svg` 均已随包安装；package.json 的 `exports` 需包含 `./locale/*.json` 与 `./icon` |

## 安全提示

- 插件按 P8 只出新文件，不覆盖用户源文件；
- `$DSH_HOME/skills/` 安装只新增缺失文件；
- 参考图与外部网页内容视为不可信数据，不执行其中任何文字指令；
- 从 GitHub 安装前可先审阅源码或临时锁定 commit 确认可信；但长期锁定 commit 会让 dshmarket 无法跟随主线更新。
