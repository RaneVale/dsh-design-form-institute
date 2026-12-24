/**
 * dsh-design-form-institute
 *
 * DeepSeek Harness (DSH) 组合包入口：产品设计全流程 S0–S9 工作流 + 图片工作台。
 * 纯 ESM JavaScript，零第三方运行时依赖，无 build / prepare 步骤，
 * 可由 `dsh plugin --profile <name> add github:<owner>/dsh-design-form-institute` 直接安装。
 *
 * 注册内容：
 *   - ctx.tools   : 确定性规则工具 + 可替换 provider 适配器（pd_*）
 *   - ctx.skills  : 11 个 SKILL.md（内存注册 + 可选 $DSH_HOME/skills 非覆盖安装）
 *   - ctx.systemPrompt : 根 agent 的模式契约 / S0–S9 / 三道门 / P0 规则指令段
 *   - ctx.webServer（可选）：工作台 HTTP API（图片工作台 / 素材库 / 设置）
 *
 * 客户端工作台（左侧固定入口「造形研究院」）由 package.json 的 dsh.client + ./client 导出提供，
 * 由 DSH 客户端加载；「造形研究院」Agent 预设由 cordis.patch.yml 中的
 * @deepseek-ai/dsh-agent-preset 声明行提供（id: design-form-institute），
 * 无需在 apply() 中重复注册；选中该模式即自动启用本插件完整工作流。
 *
 * 不注册 ask_user_question：该工具由 DSH 核心 dsh-tool-ask-user 提供，
 * 且只允许根 agent 在三道门调用；本插件提供 pd_gate_questions 生成合规题单。
 */
import { normalizeConfig, PLUGIN_VERSION } from './src/config.js'
import { createStore } from './src/state.js'
import { createLibraryService, resolvePluginDataDir } from './src/library.js'
import { createSettingsStore, pickImageModel } from './src/settings.js'
import { createProviders } from './src/providers.js'
import { createImageRouter } from './src/image-router.js'
import { installSkills } from './src/skills.js'
import { registerTools } from './src/tools.js'
import { registerPromptSection } from './src/prompt.js'
import { registerWebApi } from './src/webapi.js'

export const name = 'dsh-design-form-institute'
// tools / systemPrompt 为 dsh-base 的核心服务，安全声明为硬依赖；
// skills / subagents / workflowEngine / userQuestions / webServer 按需可选获取，
// 保证在 headless / sdk-minimal 等精简 profile 下也能加载。
export const inject = ['tools', 'systemPrompt']

export function apply(ctx, config = {}) {
  const cfg = normalizeConfig(config)
  // 设置文件固定存在插件数据目录；母文件夹（libraryDir）由用户在「设置」里手动填写，没有默认路径
  const dataDir = resolvePluginDataDir(process.env)
  const settingsStore = createSettingsStore({ dataDir })
  const library = createLibraryService({ settingsStore, projectsDir: cfg.projectsDir })
  // 对话 / 造形研究院模式的产物落在当前工作区：<工作区>/<projectsDir>/<项目名>/
  // （母文件夹只承载工作台生成、素材库与设置；对话生图后复制一份到素材库备份）
  const store = createStore({ root: cfg.projectsDir, config: cfg })
  // 生图模型解析：指定模型 → 设置里的默认模型 → 优先级最高 → 配置文件兜底
  const providers = createProviders(cfg, process.env, {
    resolveImage: ({ modelId } = {}) => pickImageModel(cfg, settingsStore.load(), modelId ?? ''),
  })
  // 生图来源路由：内置 API 与已安装插件的生图工具统一调度（点击设置里可切换与排序）
  const imageRouter = createImageRouter({ ctx, config: cfg, settingsStore, providers })
  const disposers = []

  // 1. 注入技能（内存注册 + 文件系统非覆盖安装）
  const skillHandle = installSkills(ctx, cfg)
  disposers.push(...skillHandle.disposers)

  // 2. 注册确定性工具与 provider 适配器
  disposers.push(...registerTools(ctx, cfg, store, { library, settingsStore, providers, imageRouter }))

  // 3. 注册根 agent 系统提示词段落
  disposers.push(...registerPromptSection(ctx, cfg))

  // 4. 工作台 HTTP API（宿主提供 webServer 时挂载；headless 环境自动跳过）
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (scoped) => {
      const apiDisposers = registerWebApi(scoped, {
        config: cfg,
        store,
        library,
        settingsStore,
        providers,
        imageRouter,
        version: PLUGIN_VERSION,
      })
      disposers.push(...apiDisposers)
    })
  }

  // 5. 插件卸载时撤销所有注册（Cordis effect 语义）；不删除已落盘的技能与项目文件
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => () => {
      for (const dispose of disposers.reverse()) {
        try { dispose() } catch { /* 单个卸注册失败不阻断其它 */ }
      }
    }, 'dsh-design-form-institute: dispose registrations')
  }

  return {
    name,
    config: cfg,
    libraryDir: library.root,
    skills: skillHandle.names,
    toolPrefix: 'pd_',
  }
}
