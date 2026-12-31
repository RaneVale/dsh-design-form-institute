/**
 * 工作台设置：母文件夹（手动设置）+ 默认喜好 + 生图模型 API 列表（含优先级）。
 *
 * 持久化在插件数据目录 settings.json（$DSH_HOME/design-form-institute/settings.json，
 * 与用户手动指定的母文件夹无关，切换 / 清空母文件夹不会丢设置；原子写入）。
 * 只保存配置字段名与模型标识，不保存任何 API Key 明文——密钥通过 apiKeyEnv 指向环境变量。
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { isAbsolute, join, resolve } from 'node:path'

export const ASPECTS = Object.freeze(['1:1', '4:3', '3:4', '16:9', '9:16'])
export const RESOLUTIONS = Object.freeze(['1K', '2K'])

export const ASPECT_SIZES = Object.freeze({
  '1:1': { '1K': '1024x1024', '2K': '2048x2048' },
  '4:3': { '1K': '1152x864', '2K': '2304x1728' },
  '3:4': { '1K': '864x1152', '2K': '1728x2304' },
  '16:9': { '1K': '1536x864', '2K': '3072x1728' },
  '9:16': { '1K': '864x1536', '2K': '1728x3072' },
})

export function sizeFor(aspect = '1:1', resolution = '1K', fallback = '1024x1024') {
  return ASPECT_SIZES[aspect]?.[resolution] ?? fallback
}

export const DEFAULT_PREFERENCES = Object.freeze({
  aspect: '1:1',
  resolution: '1K',
  count: 1,
  negativePrompt: '',
  defaultModelId: '',
  defaultSourceId: '',
})

const PROVIDER_TYPES = new Set(['openai', 'custom'])

function assertInt(name, value, min = 0) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min) {
    throw new Error(`设置项 ${name} 必须是 >= ${min} 的整数`)
  }
}

export function normalizePreferences(input = {}) {
  const raw = input && typeof input === 'object' ? input : {}
  const prefs = {
    aspect: ASPECTS.includes(raw.aspect) ? raw.aspect : DEFAULT_PREFERENCES.aspect,
    resolution: RESOLUTIONS.includes(raw.resolution) ? raw.resolution : DEFAULT_PREFERENCES.resolution,
    count: raw.count ?? DEFAULT_PREFERENCES.count,
    negativePrompt: typeof raw.negativePrompt === 'string' ? raw.negativePrompt.slice(0, 1000) : '',
    defaultModelId: typeof raw.defaultModelId === 'string' ? raw.defaultModelId.trim() : '',
    defaultSourceId: typeof raw.defaultSourceId === 'string' ? raw.defaultSourceId.trim().slice(0, 80) : '',
  }
  assertInt('count', prefs.count, 1)
  if (prefs.count > 4) throw new Error('设置项 count 必须在 1–4 之间')
  return prefs
}

export function normalizeModel(input = {}, seen = new Set()) {
  const raw = input && typeof input === 'object' ? input : {}
  let id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48) : ''
  if (!id || seen.has(id)) id = `m_${randomUUID().slice(0, 8)}`
  seen.add(id)
  const type = raw.type ?? 'openai'
  if (!PROVIDER_TYPES.has(type)) throw new Error(`模型 ${id}: type 必须是 openai 或 custom`)
  const timeoutMs = raw.timeoutMs ?? 120000
  assertInt(`模型 ${id} 的 timeoutMs`, timeoutMs, 1)
  if (timeoutMs > 3600000) throw new Error(`模型 ${id} 的 timeoutMs 不能超过 3600000（1 小时）`)
  const priority = raw.priority ?? 100
  assertInt(`模型 ${id} 的 priority`, priority, 1)
  const endpoint = typeof raw.endpoint === 'string' ? raw.endpoint.trim() : ''
  const apiKeyEnv = typeof raw.apiKeyEnv === 'string' ? raw.apiKeyEnv.trim() : ''
  const model = typeof raw.model === 'string' ? raw.model.trim() : ''
  const label = typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 60) : (model || '未命名模型')
  const enabled = raw.enabled !== false
  if (enabled && !/^https?:\/\//i.test(endpoint)) {
    throw new Error(`模型「${label}」已启用，但 endpoint 不是合法的 http(s) 地址`)
  }
  if (enabled && type === 'openai' && !apiKeyEnv) {
    throw new Error(`模型「${label}」为 openai 类型，必须填写 apiKeyEnv（密钥所在环境变量名）`)
  }
  return { id, label, type, endpoint, apiKeyEnv, model, timeoutMs, priority, enabled }
}

/** 母文件夹路径：只接受留空（未设置）或绝对路径；不再有任何默认路径。 */
export function normalizeLibraryDir(input) {
  if (input == null) return ''
  if (typeof input !== 'string') throw new Error('母文件夹路径必须是字符串')
  const trimmed = input.trim()
  if (!trimmed) return ''
  if (trimmed.includes('\0')) throw new Error('母文件夹路径包含非法字符')
  if (!isAbsolute(trimmed)) {
    throw new Error('母文件夹路径必须是绝对路径（例如 /root/design-output 或 D:\\design-output）')
  }
  return resolve(trimmed)
}

const SOURCE_TIMEOUT_DEFAULT = 180000

/** 规范化一个生图来源；列表顺序即优先级。builtin = 自带 API，plugin = 已安装插件工具。 */
export function normalizeSource(input = {}, seen = new Set()) {
  const raw = input && typeof input === 'object' ? input : {}
  const type = raw.type === 'plugin' ? 'plugin' : 'builtin'
  let id = typeof raw.id === 'string' ? raw.id.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48) : ''
  if (!id || seen.has(id)) id = `${type === 'plugin' ? 'p' : 'b'}_${randomUUID().slice(0, 8)}`
  seen.add(id)
  const tool = typeof raw.tool === 'string' ? raw.tool.trim().slice(0, 120) : ''
  if (type === 'plugin' && !tool) throw new Error('插件生图来源必须填写工具名（tool）')
  const timeoutMs = raw.timeoutMs ?? SOURCE_TIMEOUT_DEFAULT
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 3600000) {
    throw new Error('生图来源 timeoutMs 必须是 1000–3600000 之间的整数')
  }
  return {
    id,
    type,
    label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 60)
      : (type === 'plugin' ? (tool || '插件生图') : '造形研究院自带 API'),
    enabled: raw.enabled !== false,
    tool,
    plugin: typeof raw.plugin === 'string' ? raw.plugin.trim().slice(0, 80) : '',
    modelId: typeof raw.modelId === 'string' ? raw.modelId.trim().slice(0, 80) : '',
    timeoutMs,
  }
}

/** 读取设置中的生图来源；旧设置（无 imageSources）自动补一个内置来源，平滑升级。 */
export function listImageSources(settingsData) {
  const seen = new Set()
  const sources = []
  for (const raw of Array.isArray(settingsData?.imageSources) ? settingsData.imageSources : []) {
    try { sources.push(normalizeSource(raw, seen)) } catch { /* 忽略损坏条目 */ }
  }
  if (!sources.length) {
    sources.push(normalizeSource({ id: 'builtin', type: 'builtin', label: '造形研究院自带 API' }, seen))
  }
  return sources
}

export function enabledImageSources(settingsData) {
  return listImageSources(settingsData).filter((s) => s.enabled)
}

/** 按指定来源 → 默认来源 → 列表首个启用来源 选出本次首选来源。 */
export function pickImageSource(settingsData, sourceId = '') {
  const enabled = enabledImageSources(settingsData)
  if (sourceId) return enabled.find((s) => s.id === sourceId) ?? null
  const def = settingsData?.preferences?.defaultSourceId
  if (def) {
    const hit = enabled.find((s) => s.id === def)
    if (hit) return hit
  }
  return enabled[0] ?? null
}

export function createSettingsStore({ dataDir, now = () => new Date() } = {}) {
  if (!dataDir) throw new Error('createSettingsStore: 缺少 dataDir（插件数据目录）')
  const dir = resolve(dataDir)
  const file = join(dir, 'settings.json')

  function loadRaw() {
    if (!existsSync(file)) return null
    try {
      return JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      return null
    }
  }

  function load() {
    const raw = loadRaw() ?? {}
    let preferences
    try { preferences = normalizePreferences(raw.preferences) } catch { preferences = { ...DEFAULT_PREFERENCES } }
    let libraryDir = ''
    try { libraryDir = normalizeLibraryDir(raw.libraryDir) } catch { libraryDir = '' }
    const models = []
    const seen = new Set()
    for (const m of Array.isArray(raw.imageModels) ? raw.imageModels : []) {
      try { models.push(normalizeModel(m, seen)) } catch { /* 忽略损坏条目 */ }
    }
    const sources = listImageSources(raw)
    return {
      version: 1, libraryDir, preferences, imageModels: models, imageSources: sources,
      fallback: raw.fallback !== false, updatedAt: raw.updatedAt ?? null,
    }
  }

  function save(next) {
    const seen = new Set()
    const srcSeen = new Set()
    const sources = (Array.isArray(next.imageSources) ? next.imageSources : []).map((s) => normalizeSource(s, srcSeen))
    // 与 load() 保持一致：至少保留一个内置来源，避免保存空数组后界面显示「无来源」但实际可用
    if (!sources.length) sources.push(normalizeSource({ id: 'builtin', type: 'builtin', label: '造形研究院自带 API' }, srcSeen))
    const data = {
      version: 1,
      libraryDir: normalizeLibraryDir(next.libraryDir),
      preferences: normalizePreferences(next.preferences),
      imageModels: (Array.isArray(next.imageModels) ? next.imageModels : []).map((m) => normalizeModel(m, seen)),
      imageSources: sources,
      fallback: next.fallback !== false,
      updatedAt: now().toISOString(),
    }
    mkdirSync(dir, { recursive: true })
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
    writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8')
    renameSync(tmp, file)
    return data
  }

  function update(patch = {}) {
    const current = load()
    const next = {
      libraryDir: patch.libraryDir !== undefined ? patch.libraryDir : current.libraryDir,
      preferences: patch.preferences ? { ...current.preferences, ...patch.preferences } : current.preferences,
      imageModels: Array.isArray(patch.imageModels) ? patch.imageModels : current.imageModels,
      imageSources: Array.isArray(patch.imageSources) ? patch.imageSources : current.imageSources,
      fallback: patch.fallback !== undefined ? patch.fallback : current.fallback,
    }
    return save(next)
  }

  return { file, dataDir: dir, load, save, update }
}

/**
 * 汇总可用生图模型：设置页里启用的模型按 priority 升序（数字越小越优先），
 * 配置文件里的 providers.imageGenerate（若已配置）作为兜底排在最后。
 */
export function listImageModels(config, settingsData) {
  const list = []
  const seen = new Set()
  for (const m of settingsData?.imageModels ?? []) {
    if (seen.has(m.id)) continue
    seen.add(m.id)
    list.push({ ...m, origin: 'settings' })
  }
  const cfg = config?.providers?.imageGenerate
  if (cfg && cfg.type !== 'none') {
    list.push({
      id: '__config__',
      label: '配置文件默认',
      type: cfg.type,
      endpoint: cfg.endpoint,
      apiKeyEnv: cfg.apiKeyEnv,
      model: cfg.model,
      timeoutMs: cfg.timeoutMs,
      priority: 9999,
      enabled: true,
      origin: 'config',
    })
  }
  return list
}

export function enabledModelsSorted(config, settingsData) {
  return listImageModels(config, settingsData)
    .filter((m) => m.enabled !== false)
    .slice()
    .sort((a, b) => (a.priority ?? 9999) - (b.priority ?? 9999))
}

/** 按 modelId → 默认模型 → 优先级最高 的顺序选出本次使用的生图模型；都没有则返回 null。 */
export function pickImageModel(config, settingsData, modelId = '') {
  const enabled = enabledModelsSorted(config, settingsData)
  if (modelId) {
    return enabled.find((m) => m.id === modelId) ?? null
  }
  const def = settingsData?.preferences?.defaultModelId
  if (def) {
    const hit = enabled.find((m) => m.id === def)
    if (hit) return hit
  }
  return enabled[0] ?? null
}
