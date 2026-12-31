/**
 * 生图来源路由：可选择「造形研究院自带 API」或「已安装插件的生图工具」出图。
 *
 * 背景：DSH 里每个已安装插件通过 ctx.tools.register() 注册工具，宿主提供
 * ctx.tools.visible() / registered(name) 供同进程其它插件发现与调用。
 * 本模块把两类来源统一成 providers.imageGenerate 的返回结构，工作台与对话
 * 工作流无需各自适配：
 *
 *   builtin : 造形研究院内置多模型 API（src/providers.js，按模型优先级选择）
 *   plugin  : 调用某个已安装插件注册的生图工具（按工具参数 schema 智能映射、解析返回图片）
 *
 * 来源按 imageSources 数组顺序即优先级；某个来源失败时可按设置自动尝试下一个。
 * 只记录工具名与配置，不保存任何插件的 API Key 明文。
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path'
import { IMAGE_EXTS } from './library.js'
import {
  sizeFor, normalizeSource, listImageSources, enabledImageSources, pickImageSource,
} from './settings.js'

export { normalizeSource, listImageSources, enabledImageSources, pickImageSource }

const DEFAULT_TIMEOUT_MS = 180000
const SELF_TOOLS = new Set(['pd_image_generate', 'pd_vlm_analyze', 'pd_web_research'])

const IMAGE_NAME_RE = /(image|img|draw|drawing|paint|picture|photo|pic|illustration|生图|绘图|绘画|画图|出图|图像生成|图片生成)/i
const IMAGE_DESC_RE = /(text[\s-]*to[\s-]*image|image\s*generat|generat\w*\s+(an?\s+)?(image|picture|photo|illustration)|生图|生成图片|生成图像|绘制图片|文生图|AI\s*绘画|出图)/i
const EXCLUDE_NAME_RE = /(vlm|vision|analyze|analyse|describe|ocr|search|research|list|fetch|read|delete|remove|present|bash|shell|terminal|browser|screenshot|view|inspect|status|help|write_file|edit)/i
const GENERATE_NAME_RE = /(generat|draw|paint|create|make|生图|绘图|绘画|画图|出图)/i
const PROMPT_KEYS = ['prompt', 'text', 'description', 'query', 'instruction', 'content', 'caption', 'input']
const NEGATIVE_KEYS = ['negativePrompt', 'negative_prompt', 'negPrompt', 'neg_prompt', 'avoid', 'exclude', 'negative']
const SIZE_KEYS = ['size', 'imageSize', 'dimensions', 'resolution']
const ASPECT_KEYS = ['aspect', 'aspectRatio', 'aspect_ratio', 'ratio']
const COUNT_KEYS = ['n', 'count', 'num', 'numImages', 'num_images', 'number', 'batchSize', 'batch_size']
const OUTPUT_KEYS = ['outputPath', 'output', 'savePath', 'save_path', 'filePath', 'file_path', 'filename', 'path']
const MODEL_KEYS = ['model', 'modelName', 'model_name', 'modelId', 'model_id']

/** Node 18.0–18.16 没有 AbortSignal.timeout，做等价降级避免运行时 TypeError。 */
export function timeoutSignal(ms) {
  const timeout = Number(ms) > 0 ? Number(ms) : DEFAULT_TIMEOUT_MS
  if (typeof AbortSignal?.timeout === 'function') return AbortSignal.timeout(timeout)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  if (typeof timer.unref === 'function') timer.unref()
  const signal = controller.signal
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
  return signal
}

function guessExt(buffer) {
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50) return '.png'
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8) return '.jpg'
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF') return '.webp'
  if (buffer.length >= 6 && (buffer.toString('ascii', 0, 6) === 'GIF87a' || buffer.toString('ascii', 0, 6) === 'GIF89a')) return '.gif'
  return ''
}

function targetPathFor(outputPath, index) {
  if (!outputPath) return null
  if (index === 0) return outputPath
  const ext = extname(outputPath)
  return join(dirname(outputPath), `${basename(outputPath, ext)}-${index + 1}${ext || '.png'}`)
}

/** 读取宿主当前注册的全部工具定义；兼容 DSH 0.3.0-rc.1 之后的不同服务版本。 */
export function listRegisteredTools(toolsService) {
  if (!toolsService) return []
  try {
    if (typeof toolsService.visible === 'function') {
      const list = toolsService.visible()
      if (Array.isArray(list)) return list.filter((t) => t && typeof t.name === 'string')
    }
  } catch { /* 服务尚未就绪 */ }
  try {
    if (typeof toolsService.getAll === 'function') {
      const list = toolsService.getAll()
      if (Array.isArray(list)) return list.filter((t) => t && typeof t.name === 'string')
    }
  } catch { /* 未选 root */ }
  const found = []
  try {
    if (typeof toolsService.names === 'function') {
      const info = toolsService.names()
      const names = Array.isArray(info) ? info : [...(info?.restrictable ?? []), ...(info?.known ?? [])]
      for (const name of new Set(names)) {
        try {
          const def = typeof toolsService.registered === 'function'
            ? toolsService.registered(name)
            : (typeof toolsService.get === 'function' ? toolsService.get(name) : null)
          if (def && typeof def.name === 'string') found.push(def)
        } catch { /* 单个工具不可见 */ }
      }
    }
  } catch { /* 忽略 */ }
  return found
}

function lookupTool(toolsService, name) {
  if (!toolsService || !name) return null
  try {
    if (typeof toolsService.registered === 'function') {
      const hit = toolsService.registered(name)
      if (hit) return hit
    }
  } catch { /* 继续尝试 */ }
  try {
    if (typeof toolsService.get === 'function') return toolsService.get(name) ?? null
  } catch { /* 继续尝试 */ }
  return null
}

/** 从已安装插件的工具里发现生图候选；不做任何自动调用，仅列出供用户选择。 */
export function discoverPluginImageTools(toolsService, { exclude = SELF_TOOLS } = {}) {
  const blocked = new Set(exclude)
  const result = []
  for (const def of listRegisteredTools(toolsService)) {
    const name = def.name
    if (blocked.has(name) || name.startsWith('pd_')) continue
    const desc = typeof def.description === 'string' ? def.description : ''
    const byName = IMAGE_NAME_RE.test(name)
    const byDesc = IMAGE_DESC_RE.test(desc)
    if (!byName && !byDesc) continue
    if (EXCLUDE_NAME_RE.test(name) && !GENERATE_NAME_RE.test(name)) continue
    const props = def.parameters?.properties ?? {}
    result.push({
      name,
      label: name,
      description: desc.slice(0, 240),
      plugin: name.includes('__') ? name.split('__')[0] : (desc.match(/^\[([^\]]+)\]/)?.[1] || ''),
      parameters: Object.keys(props),
      score: (byName ? 2 : 0) + (byDesc ? 2 : 0) + (Object.prototype.hasOwnProperty.call(props, 'prompt') ? 1 : 0),
    })
  }
  return result.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .map(({ score, ...rest }) => rest)
}

function pickKey(props, candidates) {
  for (const key of candidates) {
    if (Object.prototype.hasOwnProperty.call(props, key)) return key
  }
  return null
}

/**
 * 按目标工具的 JSON Schema 映射参数；只传该工具认识的字段。
 * 无法映射的必填字段会返回 missing，由调用方诚实报错并触发回退。
 */
export function mapToolArgs(definition, args) {
  const schema = definition?.parameters && typeof definition.parameters === 'object' ? definition.parameters : {}
  const props = schema.properties && typeof schema.properties === 'object' ? schema.properties : null
  const required = Array.isArray(schema.required) ? schema.required : []
  const mapped = {}
  const out = { args: mapped, missing: [] }

  if (!props) {
    // 宽松工具（无 properties）：按常见约定传参
    Object.assign(mapped, {
      prompt: args.prompt,
      negativePrompt: args.negativePrompt || undefined,
      size: args.size,
      n: args.n ?? 1,
      seed: args.seed ?? undefined,
      outputPath: args.outputPath,
    })
    for (const k of Object.keys(mapped)) if (mapped[k] === undefined) delete mapped[k]
    return out
  }

  const set = (keys, value) => {
    if (value === undefined || value === null || value === '') return false
    const key = pickKey(props, keys)
    if (!key) return false
    const prop = props[key] || {}
    let v = value
    if (Array.isArray(prop.enum) && prop.enum.length && !prop.enum.includes(v)) {
      // 枚举尺寸不匹配时，优先找相同风格的枚举值（例如只支持 1024x1024）
      const str = String(v)
      const hit = prop.enum.find((e) => String(e) === str) ?? prop.enum.find((e) => /^\d+x\d+$/.test(String(e)))
      if (hit !== undefined) v = hit
      else return false
    }
    if (prop.type === 'integer' || prop.type === 'number') {
      const num = Number(v)
      if (Number.isFinite(num)) v = prop.type === 'integer' ? Math.round(num) : num
    }
    mapped[key] = v
    return true
  }

  const promptSet = set(PROMPT_KEYS, args.prompt)
  set(NEGATIVE_KEYS, args.negativePrompt)
  const sizeSet = set(SIZE_KEYS, args.size)
  if (!sizeSet) set(ASPECT_KEYS, args.aspect)
  set(COUNT_KEYS, args.n)
  set(OUTPUT_KEYS, args.outputPath)
  set(MODEL_KEYS, args.model)
  if (args.seed !== undefined && args.seed !== null) set(['seed'], args.seed)

  // 工具没有独立负向词字段时，对 prompt 风格的工具追加「避免出现：…」
  if (args.negativePrompt && !pickKey(props, NEGATIVE_KEYS) && promptSet) {
    const key = pickKey(props, PROMPT_KEYS)
    mapped[key] = `${mapped[key]}\n\n避免出现：${args.negativePrompt}`
  }

  for (const key of required) {
    if (mapped[key] === undefined) out.missing.push(key)
  }
  return out
}

/** 从工具返回值中递归提取图片（本地路径 / data URL / http URL / base64 / Markdown 图片）。 */
export function extractImages(value, { maxDepth = 6, maxNodes = 500 } = {}) {
  const found = []
  const seenObj = new Set()
  let nodes = 0

  const push = (type, payload) => {
    if (found.some((x) => x.type === type && x.payload === payload)) return
    found.push({ type, payload })
  }

  const parseText = (text) => {
    const s = String(text).trim()
    if (!s) return
    // Markdown 图片：![alt](url-or-path)
    for (const m of s.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) pushCandidate(m[1].trim())
    // 直接是 data URL 或纯 base64（去掉逗号后的尾巴，避免把附带文本混入 base64 数据）
    const dataUrl = /^(data:image\/[a-z0-9.+-]+;base64,)([a-zA-Z0-9+/=\s]+)/i.exec(s)
    if (dataUrl) return push('dataUrl', dataUrl[1] + dataUrl[2].replace(/\s+/g, ''))
    if (/^https?:\/\//i.test(s)) return push('url', s)
    if (isAbsolute(s) && IMAGE_EXTS.has(extname(s).toLowerCase()) && existsSync(s)) return push('file', s)
    if (s.length >= 64 && /^[a-zA-Z0-9+/=\s]+$/.test(s)) {
      const compact = s.replace(/\s+/g, '')
      try {
        const buf = Buffer.from(compact, 'base64')
        if (guessExt(buf)) return push('buffer', buf)
        if (compact.length > 1000) return push('base64', compact)
      } catch { /* 普通文本 */ }
    }
    // 工具常返回 JSON 字符串；解析失败或其中不含图片时继续按文本提取，避免漏掉夹带的路径/URL
    let parsedJson = false
    if (s.startsWith('{') || s.startsWith('[')) {
      const before = found.length
      try {
        visit(JSON.parse(s), 1)
        parsedJson = true
      } catch { /* 普通文本，继续走文本提取 */ }
      if (parsedJson && found.length > before) return
    }
    // 文本里夹带图片路径或 URL
    for (const m of s.matchAll(/https?:\/\/[^\s"'<>)]+/gi)) pushCandidate(m[0])
    for (const m of s.matchAll(/[a-zA-Z]:[\\/][^\s"'<>)]+\.(?:png|jpe?g|webp|gif)/gi)) pushCandidate(m[0])
    for (const m of s.matchAll(/\/[\w./\-一-龥]+\.(?:png|jpe?g|webp|gif)/gi)) pushCandidate(m[0])
  }

  const pushCandidate = (raw) => {
    if (!raw) return
    if (/^data:image\//i.test(raw)) return push('dataUrl', raw)
    if (/^https?:\/\//i.test(raw)) return push('url', raw)
    if (IMAGE_EXTS.has(extname(raw).toLowerCase()) && existsSync(raw)) return push('file', resolve(raw))
  }

  const visit = (node, depth) => {
    if (depth > maxDepth || ++nodes > maxNodes || node == null) return
    if (Buffer.isBuffer(node) || node instanceof Uint8Array) {
      const buf = Buffer.from(node)
      if (guessExt(buf)) push('buffer', buf)
      return
    }
    if (typeof node === 'string') return parseText(node)
    if (typeof node !== 'object') return
    if (seenObj.has(node)) return
    seenObj.add(node)
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1)
      return
    }
    // 遍历所有字段的值（不再只认固定字段名），兼容「result / image_data / generated_files」等命名；
    // 仅跳过输入回显字段，避免把用户提示词里的 URL 误当成生成结果
    for (const [key, val] of Object.entries(node)) {
      if (/^(prompt|negativePrompt|negative_prompt|instruction|query|request)$/i.test(key)) continue
      visit(val, depth + 1)
    }
  }

  visit(value, 0)
  return found
}

/** 把提取到的图片统一落盘到目标路径（多张用 -2/-3 命名）。 */
async function saveExtracted(extracted, outputPath, timeoutMs) {
  const images = []
  let index = 0
  for (const item of extracted) {
    const target = targetPathFor(outputPath, index)
    if (!target) break
    let buffer = null
    let url = null
    if (item.type === 'buffer') buffer = item.payload
    else if (item.type === 'dataUrl' || item.type === 'base64') {
      const raw = item.type === 'dataUrl' ? item.payload.replace(/^data:image\/[^;]+;base64,/i, '') : item.payload
      try { buffer = Buffer.from(raw, 'base64') } catch { /* 忽略损坏数据 */ }
    } else if (item.type === 'file') {
      const src = resolve(item.payload)
      if (src === resolve(target)) {
        images.push({ url: null, b64_json: null, outputPath: target, saved: true })
        index++
        continue
      }
      if (existsSync(src)) {
        const loaded = readFileSync(src)
        if (guessExt(loaded)) {
          mkdirSync(dirname(target), { recursive: true })
          copyFileSync(src, target)
          images.push({ url: null, b64_json: null, outputPath: target, saved: true })
          index++
          continue
        }
      }
      continue
    } else if (item.type === 'url') {
      url = item.payload
      try {
        const resp = await fetch(url, { signal: timeoutSignal(timeoutMs) })
        if (resp.ok) buffer = Buffer.from(await resp.arrayBuffer())
      } catch { /* 下载失败保留 url，不落盘 */ }
    }
    if (buffer && buffer.length) {
      let dest = target
      const g = guessExt(buffer)
      const curExt = extname(dest).toLowerCase()
      if (g && curExt !== g) dest = dest.slice(0, dest.length - curExt.length) + g
      else if (!curExt) dest += g || '.png'
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, buffer)
      images.push({ url, b64_json: null, outputPath: dest, saved: true })
      index++
    }
    // 下载失败或损坏的数据不占位，保证后续有效图片编号连续
  }
  return images
}

function pluginFailure(error, message, extra = {}) {
  return { ok: false, error, message, ...extra }
}

/** 调用某个已安装插件注册的生图工具，并归一化为内置 provider 的返回结构。 */
export async function generateViaPluginTool(toolsService, source, args) {
  const definition = lookupTool(toolsService, source.tool)
  if (!definition || typeof definition.execute !== 'function') {
    return pluginFailure('PLUGIN_TOOL_NOT_FOUND', `找不到已安装插件的生图工具「${source.tool}」；请确认插件已安装并启用，或到「设置」重新扫描`)
  }
  const mapped = mapToolArgs(definition, args)
  if (mapped.missing.length) {
    return pluginFailure('PLUGIN_TOOL_INCOMPATIBLE', `插件工具「${source.tool}」缺少必需参数：${mapped.missing.join('、')}；可换一个来源或配置其它插件`)
  }
  let raw
  try {
    const exec = {
      callId: `dfi-${Date.now()}`,
      name: source.tool,
      arguments: mapped.args,
      signal: timeoutSignal(source.timeoutMs || DEFAULT_TIMEOUT_MS),
    }
    raw = await definition.execute(mapped.args, exec)
  } catch (error) {
    return pluginFailure('PLUGIN_TOOL_FAILED', error instanceof Error ? error.message : String(error))
  }
  const extracted = extractImages(raw)
  if (!extracted.length) {
    return pluginFailure('PLUGIN_NO_IMAGE', `插件工具「${source.tool}」已执行，但返回结果里没有可识别的图片（路径 / data URL / base64 / 图片链接）`)
  }
  const images = await saveExtracted(extracted, args.outputPath, source.timeoutMs || DEFAULT_TIMEOUT_MS)
  if (!images.some((i) => i.saved)) {
    return pluginFailure('PLUGIN_NOT_SAVED', `插件工具「${source.tool}」返回了图片，但未能保存到目标文件`)
  }
  return {
    ok: true,
    provider: `plugin:${source.tool}`,
    model: source.label,
    modelId: source.id,
    modelLabel: source.label,
    size: args.size,
    seed: args.seed ?? null,
    images,
    sourceType: 'plugin',
    tool: source.tool,
    note: `由已安装插件工具 ${source.tool} 生成`,
  }
}

/**
 * 创建生图来源路由器。工作台 API 与对话 pd_image_generate 共用同一个实例。
 * options: { ctx, config, settingsStore, providers }
 */
export function createImageRouter({ ctx, config, settingsStore, providers } = {}) {
  const toolsService = ctx?.tools ?? null

  function currentSettings() {
    return settingsStore ? settingsStore.load() : { preferences: {}, imageSources: [] }
  }

  function sources() {
    return listImageSources(currentSettings())
  }

  function discovered() {
    return discoverPluginImageTools(toolsService)
  }

  async function generate(request = {}) {
    const settings = currentSettings()
    const enabled = enabledImageSources(settings)
    if (!enabled.length) {
      return pluginFailure('SOURCE_NOT_CONFIGURED', '没有可用的生图来源，请到「设置 → 生图来源」启用一个来源')
    }
    const wanted = typeof request.sourceId === 'string' && request.sourceId.trim() ? request.sourceId.trim() : ''
    const first = wanted ? enabled.find((s) => s.id === wanted) : pickImageSource(settings, '')
    if (wanted && !first) {
      return pluginFailure('SOURCE_NOT_FOUND', `找不到或已停用生图来源「${wanted}」`)
    }
    // 显式指定来源时只尝试该来源，失败直接报错；未指定时可按优先级回退
    const fallback = settings.fallback !== false && !wanted
    const ordered = fallback
      ? [first, ...enabled.filter((s) => s.id !== first.id)]
      : [first]
    const attempts = []
    let last = null
    for (const source of ordered) {
      let result
      if (source.type === 'plugin') {
        result = await generateViaPluginTool(toolsService, source, request)
      } else {
        const modelId = source.modelId || request.modelId || ''
        const size = request.size || (request.aspect || request.resolution ? sizeFor(request.aspect || '1:1', request.resolution || '1K', '1024x1024') : '1024x1024')
        result = await providers.imageGenerate({ ...request, modelId, size })
      }
      attempts.push({ id: source.id, label: source.label, type: source.type, tool: source.tool || '', ok: Boolean(result?.ok), error: result?.error || '' })
      if (result?.ok) return { ...result, sourceId: source.id, sourceType: source.type, attempts }
      last = result
    }
    return {
      ...(last ?? pluginFailure('GENERATE_FAILED', '生成失败')),
      attempts,
      message: attempts.length > 1
        ? `${last?.message ?? '生成失败'}（已依次尝试 ${attempts.length} 个来源）`
        : (last?.message ?? '生成失败'),
    }
  }

  return { sources, discovered, generate, pickSource: (id) => pickImageSource(currentSettings(), id) }
}
