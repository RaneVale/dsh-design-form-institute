/**
 * 工作台设置：默认喜好 + 生图模型 API 列表（含优先级）。
 *
 * 持久化在母文件夹的 settings.json（原子写入）。只保存配置字段名与模型标识，
 * 不保存任何 API Key 明文——密钥通过 apiKeyEnv 指向环境变量。
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'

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

export function createSettingsStore({ libraryDir, now = () => new Date() } = {}) {
  if (!libraryDir) throw new Error('createSettingsStore: 缺少 libraryDir')
  const file = join(libraryDir, 'settings.json')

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
    const models = []
    const seen = new Set()
    for (const m of Array.isArray(raw.imageModels) ? raw.imageModels : []) {
      try { models.push(normalizeModel(m, seen)) } catch { /* 忽略损坏条目 */ }
    }
    return { version: 1, preferences, imageModels: models, updatedAt: raw.updatedAt ?? null }
  }

  function save(next) {
    const seen = new Set()
    const data = {
      version: 1,
      preferences: normalizePreferences(next.preferences),
      imageModels: (Array.isArray(next.imageModels) ? next.imageModels : []).map((m) => normalizeModel(m, seen)),
      updatedAt: now().toISOString(),
    }
    mkdirSync(libraryDir, { recursive: true })
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
    writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8')
    renameSync(tmp, file)
    return data
  }

  function update(patch = {}) {
    const current = load()
    const next = {
      preferences: patch.preferences ? { ...current.preferences, ...patch.preferences } : current.preferences,
      imageModels: Array.isArray(patch.imageModels) ? patch.imageModels : current.imageModels,
    }
    return save(next)
  }

  return { file, load, save, update }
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
