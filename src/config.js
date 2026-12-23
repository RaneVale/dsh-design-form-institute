/**
 * 插件配置默认值与校验。
 * 所有可调参数都必须能通过 cordis.patch.yml 覆盖（无硬编码可调参数）。
 */
import { homedir } from 'node:os'
import { join, isAbsolute } from 'node:path'

/** 插件自身 SemVer，与 DSH 运行时版本无关；每次修改均须按 SemVer 递增并同步 package.json.version */
export const PLUGIN_VERSION = '4.0.0'

export const DEFAULTS = Object.freeze({
  /** 插件母文件夹：留空 = $DSH_HOME/design-form-institute；所有生成文件都落在这里 */
  libraryDir: '',
  /** 项目子文件夹根：相对路径解析到母文件夹下 */
  projectsDir: 'projects',
  installSkillsToHome: true,
  promptOrder: 118,
  defaultScope: 'auto',
  directionsPerRun: 3,
  strengthsPerDirection: 2,
  maxAutoReworkRounds: 2,
  maxRevisionRounds: 2,
  maxGateAQuestions: 3,
  maxImages: 24,
  maxSubagents: 60,
  maxTotalReworkRounds: 4,
  maxParallelAgents: 3,
  providers: {
    imageGenerate: { type: 'none', endpoint: '', apiKeyEnv: '', model: '', timeoutMs: 120000 },
    vlmAnalyze: { type: 'none', endpoint: '', apiKeyEnv: '', model: '', timeoutMs: 90000 },
    webResearch: { type: 'none', endpoint: '', apiKeyEnv: '', model: '', timeoutMs: 30000 },
  },
})

const PROVIDER_TYPES = new Set(['none', 'openai', 'custom'])
const INT_FIELDS = [
  'promptOrder', 'directionsPerRun', 'strengthsPerDirection',
  'maxAutoReworkRounds', 'maxRevisionRounds', 'maxGateAQuestions',
  'maxImages', 'maxSubagents', 'maxTotalReworkRounds', 'maxParallelAgents',
]
const BOOL_FIELDS = ['installSkillsToHome']

function assertInt(name, value, min = 0) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min) {
    throw new Error(`dsh-design-form-institute: config.${name} 必须是 >= ${min} 的整数`)
  }
}

function normalizeProvider(name, input) {
  const base = DEFAULTS.providers[name]
  const raw = input && typeof input === 'object' ? input : {}
  const result = {
    type: raw.type ?? base.type,
    endpoint: raw.endpoint ?? base.endpoint,
    apiKeyEnv: raw.apiKeyEnv ?? base.apiKeyEnv,
    model: raw.model ?? base.model,
    timeoutMs: raw.timeoutMs ?? base.timeoutMs,
  }
  if (!PROVIDER_TYPES.has(result.type)) {
    throw new Error(`dsh-design-form-institute: providers.${name}.type 必须是 none / openai / custom`)
  }
  assertInt(`providers.${name}.timeoutMs`, result.timeoutMs, 1)
  return result
}

export function normalizeConfig(input = {}) {
  const raw = input && typeof input === 'object' ? input : {}
  const cfg = { ...DEFAULTS, ...raw }
  for (const key of INT_FIELDS) assertInt(key, cfg[key], key === 'promptOrder' ? -10000 : 0)
  for (const key of BOOL_FIELDS) {
    if (typeof cfg[key] !== 'boolean') {
      throw new Error(`dsh-design-form-institute: config.${key} 必须是布尔值`)
    }
  }
  if (!['auto', 'A', 'B', 'C'].includes(cfg.defaultScope)) {
    throw new Error('dsh-design-form-institute: config.defaultScope 必须是 auto / A / B / C')
  }
  if (typeof cfg.libraryDir !== 'string' || cfg.libraryDir.includes('..')) {
    throw new Error('dsh-design-form-institute: config.libraryDir 必须是字符串且不允许包含 ..')
  }
  if (typeof cfg.projectsDir !== 'string' || cfg.projectsDir.trim() === '') {
    throw new Error('dsh-design-form-institute: config.projectsDir 必须是非空字符串')
  }
  if (!isAbsolute(cfg.projectsDir) && cfg.projectsDir.includes('..')) {
    throw new Error('dsh-design-form-institute: config.projectsDir 不允许包含 .. 路径穿越')
  }
  cfg.providers = {
    imageGenerate: normalizeProvider('imageGenerate', raw.providers?.imageGenerate),
    vlmAnalyze: normalizeProvider('vlmAnalyze', raw.providers?.vlmAnalyze),
    webResearch: normalizeProvider('webResearch', raw.providers?.webResearch),
  }
  return cfg
}

export function resolveDshHome(env = process.env) {
  return env.DSH_HOME && env.DSH_HOME.trim() !== '' ? env.DSH_HOME : join(homedir(), '.dsh')
}
