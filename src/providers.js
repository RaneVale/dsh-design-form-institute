/**
 * 可替换 provider 适配层（§10.2 / Q1）。
 *
 * 图像生成 / VLM / 检索均通过配置路由与环境变量密钥接入；换 provider 不改工作流。
 * 未配置或调用失败时诚实返回结构化错误，绝不伪造图片、VLM 结论或调研来源。
 *
 * 图像生成支持多模型：由 options.resolveImage({ modelId }) 按「指定模型 → 默认喜好 → 优先级」
 * 选出本次使用的模型（见 src/settings.js 的 pickImageModel）。
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { sizeFor } from './settings.js'

/** Node 18.0–18.16 没有 AbortSignal.timeout，做等价降级避免运行时 TypeError。 */
function timeoutSignal(ms) {
  const timeout = Number(ms) > 0 ? Number(ms) : 120000
  if (typeof AbortSignal?.timeout === 'function') return AbortSignal.timeout(timeout)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  if (typeof timer.unref === 'function') timer.unref()
  const signal = controller.signal
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
  return signal
}

function unavailable(provider, message) {
  return { ok: false, error: 'PROVIDER_NOT_CONFIGURED', provider, message }
}

function keyMissing(envName) {
  return { ok: false, error: 'PROVIDER_KEY_MISSING', message: `环境变量 ${envName} 未设置` }
}

function requestFailed(error) {
  return {
    ok: false,
    error: 'PROVIDER_REQUEST_FAILED',
    message: error instanceof Error ? error.message : String(error),
  }
}

async function postJson(endpoint, body, { apiKey, timeoutMs }) {
  const headers = { 'content-type': 'application/json' }
  if (apiKey) headers.authorization = `Bearer ${apiKey}`
  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: timeoutSignal(timeoutMs),
  })
  const text = await response.text()
  let json
  try { json = JSON.parse(text) } catch { json = { raw: text } }
  if (!response.ok) {
    return {
      ok: false,
      error: 'PROVIDER_HTTP_ERROR',
      status: response.status,
      message: typeof json?.error === 'string' ? json.error : text.slice(0, 500),
    }
  }
  return { ok: true, data: json }
}

function imageDataUrl(filePath) {
  const bytes = readFileSync(filePath)
  const ext = filePath.toLowerCase().endsWith('.png') ? 'png'
    : filePath.toLowerCase().endsWith('.webp') ? 'webp' : 'jpeg'
  return `data:image/${ext};base64,${bytes.toString('base64')}`
}

/** 第 index 张图的落盘路径：首张用原路径，其余在扩展名前加 -2、-3… */
function targetPathFor(outputPath, index) {
  if (!outputPath) return null
  if (index === 0) return outputPath
  const ext = extname(outputPath)
  return join(dirname(outputPath), `${basename(outputPath, ext)}-${index + 1}${ext || '.png'}`)
}

function guessExt(buffer) {
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50) return '.png'
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8) return '.jpg'
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF') return '.webp'
  if (buffer.length >= 6 && (buffer.toString('ascii', 0, 6) === 'GIF87a' || buffer.toString('ascii', 0, 6) === 'GIF89a')) return '.gif'
  return ''
}

export function createProviders(config, env = process.env, options = {}) {
  const imageCfg = config.providers.imageGenerate
  const vlmCfg = config.providers.vlmAnalyze
  const webCfg = config.providers.webResearch
  const resolveImage = typeof options.resolveImage === 'function' ? options.resolveImage : null

  async function imageGenerate({
    prompt, outputPath, size, aspect, resolution, n = 1, seed = null,
    modelId = '', negativePrompt = '',
  }) {
    // 1. 选出本次使用的模型
    let cfg = imageCfg
    let picked = null
    if (resolveImage) {
      picked = resolveImage({ modelId })
      if (!picked) {
        return unavailable('imageGenerate', '未配置可用的图像生成模型；请到「造形研究院 → 设置」添加生图模型 API，或在 cordis.patch.yml 配置 providers.imageGenerate')
      }
      cfg = {
        type: picked.type, endpoint: picked.endpoint, apiKeyEnv: picked.apiKeyEnv,
        model: picked.model, timeoutMs: picked.timeoutMs,
      }
    } else if (imageCfg.type === 'none') {
      return unavailable('imageGenerate', '未配置图像生成 provider；请在工作台「设置」添加模型，或在 cordis.patch.yml 的 providers.imageGenerate 中配置 openai/custom')
    }
    const modelLabel = picked ? { id: picked.id ?? '', label: picked.label ?? picked.model ?? '', model: picked.model ?? '' } : { id: '__config__', label: '配置文件默认', model: cfg.model ?? '' }

    // 2. 密钥与参数
    const apiKey = cfg.apiKeyEnv ? env[cfg.apiKeyEnv] : undefined
    if (cfg.type === 'openai' && !apiKey) return keyMissing(cfg.apiKeyEnv || '（未填写 apiKeyEnv）')
    const finalSize = size || (aspect || resolution ? sizeFor(aspect || '1:1', resolution || '1K', '1024x1024') : '1024x1024')
    const cleanNegative = typeof negativePrompt === 'string' ? negativePrompt.trim() : ''

    let body
    if (cfg.type === 'openai') {
      const fullPrompt = cleanNegative ? `${prompt}\n\n避免出现：${cleanNegative}` : prompt
      body = { model: cfg.model || 'gpt-image-1', prompt: fullPrompt, n, size: finalSize }
    } else {
      body = {
        prompt, negativePrompt: cleanNegative, outputPath, size: finalSize, n, seed,
        model: cfg.model || undefined,
      }
    }

    // 3. 调用
    let result
    try {
      result = await postJson(cfg.endpoint, body, { apiKey, timeoutMs: cfg.timeoutMs })
    } catch (error) {
      return requestFailed(error)
    }
    if (!result.ok) return result

    // 4. 取图并落盘（b64_json 直接写；仅返回 url 时下载后写）
    const items = result.data?.data ?? result.data?.images ?? []
    if (!items.length) return { ok: false, error: 'PROVIDER_EMPTY_RESULT', message: 'provider 未返回图像' }

    const images = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i] ?? {}
      let savedPath = null
      let buffer = null
      if (typeof item.b64_json === 'string' && item.b64_json) {
        buffer = Buffer.from(item.b64_json, 'base64')
      } else if (typeof item.url === 'string' && item.url && outputPath) {
        try {
          const resp = await fetch(item.url, { signal: timeoutSignal(cfg.timeoutMs) })
          if (resp.ok) buffer = Buffer.from(await resp.arrayBuffer())
        } catch { /* 下载失败则保留 url，不落盘 */ }
      }
      if (buffer && outputPath) {
        let target = targetPathFor(outputPath, i)
        const g = guessExt(buffer)
        const curExt = extname(target).toLowerCase()
        if (g && curExt !== g) target = target.slice(0, target.length - curExt.length) + g
        else if (!curExt) target += g || '.png'
        mkdirSync(dirname(target), { recursive: true })
        writeFileSync(target, buffer)
        savedPath = target
      }
      images.push({
        url: item.url ?? null,
        b64_json: item.b64_json ?? null,
        outputPath: savedPath ?? (outputPath ?? null),
        saved: Boolean(savedPath),
      })
    }

    return {
      ok: true,
      provider: cfg.type,
      model: modelLabel.model,
      modelId: modelLabel.id,
      modelLabel: modelLabel.label,
      size: finalSize,
      seed,
      images,
      note: '图像来源与种子已记录，供多视角一致性追溯（FR-5.4/5.5）',
    }
  }

  async function vlmAnalyze({ imagePaths = [], prompt, blindContext = {} }) {
    if (vlmCfg.type === 'none') {
      return unavailable('vlmAnalyze', '未配置 VLM provider；评审官必须能看图（§10.4），否则审美门失效')
    }
    const apiKey = vlmCfg.apiKeyEnv ? env[vlmCfg.apiKeyEnv] : undefined
    if (vlmCfg.type === 'openai' && !apiKey) return keyMissing(vlmCfg.apiKeyEnv || '（未填写 apiKeyEnv）')
    // 评审官必须能看全所有图：缺失图片文件要如实报错，不得静默少看
    const missing = (Array.isArray(imagePaths) ? imagePaths : []).filter((p) => !existsSync(p))
    if (vlmCfg.type === 'openai' && missing.length) {
      return { ok: false, error: 'IMAGE_FILE_MISSING', message: `待评审图片不存在：${missing.join('、')}` }
    }
    // P1 盲评：仅允许「定位 + 约束 + 强度档」，绝不透传生成提示词
    const safeContext = {
      positioning: blindContext.positioning ?? '',
      constraints: blindContext.constraints ?? [],
      strength: blindContext.strength ?? '',
      rubric: blindContext.rubric ?? '',
    }
    const body = vlmCfg.type === 'openai'
      ? {
          model: vlmCfg.model || 'gpt-4o-mini',
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: `${prompt}\n\n[盲评上下文]\n${JSON.stringify(safeContext)}` },
              ...(Array.isArray(imagePaths) ? imagePaths : []).map((p) => ({ type: 'image_url', image_url: { url: imageDataUrl(p) } })),
            ],
          }],
        }
      : { prompt, imagePaths, blindContext: safeContext, model: vlmCfg.model || undefined }
    let result
    try {
      result = await postJson(vlmCfg.endpoint, body, { apiKey, timeoutMs: vlmCfg.timeoutMs })
    } catch (error) {
      return requestFailed(error)
    }
    if (!result.ok) return result
    const content = result.data?.choices?.[0]?.message?.content ?? result.data?.content ?? result.data?.analysis ?? ''
    return { ok: true, provider: vlmCfg.type, content, blindContext: safeContext }
  }

  async function webResearch({ query, maxSources = 5 }) {
    if (webCfg.type === 'none') {
      return unavailable('webResearch', '未配置检索 provider；无来源时请降级为「无依据，属假设」，不得编造调研数据')
    }
    const apiKey = webCfg.apiKeyEnv ? env[webCfg.apiKeyEnv] : undefined
    let result
    try {
      result = await postJson(webCfg.endpoint, { query, maxSources, model: webCfg.model || undefined }, {
        apiKey,
        timeoutMs: webCfg.timeoutMs,
      })
    } catch (error) {
      return requestFailed(error)
    }
    if (!result.ok) return result
    const results = Array.isArray(result.data?.results) ? result.data.results : []
    return {
      ok: true,
      provider: webCfg.type,
      query,
      sources: results.slice(0, maxSources).map((r) => ({
        title: r.title ?? '',
        url: r.url ?? '',
        snippet: r.snippet ?? r.summary ?? '',
      })).filter((r) => r.url),
    }
  }

  return { imageGenerate, vlmAnalyze, webResearch }
}
