/**
 * 可替换 provider 适配层（§10.2 / Q1）。
 *
 * 图像生成 / VLM / 检索均通过配置路由与环境变量密钥接入；换 provider 不改工作流。
 * 未配置或调用失败时诚实返回结构化错误，绝不伪造图片、VLM 结论或调研来源。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

function unavailable(provider, message) {
  return { ok: false, error: 'PROVIDER_NOT_CONFIGURED', provider, message }
}

function keyMissing(envName) {
  return { ok: false, error: 'PROVIDER_KEY_MISSING', message: `环境变量 ${envName} 未设置` }
}

async function postJson(endpoint, body, { apiKey, timeoutMs }) {
  const headers = { 'content-type': 'application/json' }
  if (apiKey) headers.authorization = `Bearer ${apiKey}`
  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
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

export function createProviders(config, env = process.env) {
  const imageCfg = config.providers.imageGenerate
  const vlmCfg = config.providers.vlmAnalyze
  const webCfg = config.providers.webResearch

  async function imageGenerate({ prompt, outputPath, size = '1024x1024', n = 1, seed = null }) {
    if (imageCfg.type === 'none') {
      return unavailable('imageGenerate', '未配置图像生成 provider；请在 cordis.patch.yml 的 providers.imageGenerate 中配置 openai/custom')
    }
    const apiKey = imageCfg.apiKeyEnv ? env[imageCfg.apiKeyEnv] : undefined
    if (imageCfg.type === 'openai' && !apiKey) return keyMissing(imageCfg.apiKeyEnv)
    const body = imageCfg.type === 'openai'
      ? { model: imageCfg.model || 'gpt-image-1', prompt, n, size }
      : { prompt, outputPath, size, n, seed, model: imageCfg.model || undefined }
    const result = await postJson(imageCfg.endpoint, body, { apiKey, timeoutMs: imageCfg.timeoutMs })
    if (!result.ok) return result
    const items = result.data?.data ?? result.data?.images ?? []
    if (!items.length) return { ok: false, error: 'PROVIDER_EMPTY_RESULT', message: 'provider 未返回图像' }
    if (outputPath && items[0].b64_json) {
      mkdirSync(dirname(outputPath), { recursive: true })
      writeFileSync(outputPath, Buffer.from(items[0].b64_json, 'base64'))
    }
    return {
      ok: true,
      provider: imageCfg.type,
      seed,
      images: items.map((item) => ({ url: item.url ?? null, b64_json: item.b64_json ?? null, outputPath: outputPath ?? null })),
      note: '图像来源与种子已记录，供多视角一致性追溯（FR-5.4/5.5）',
    }
  }

  async function vlmAnalyze({ imagePaths = [], prompt, blindContext = {} }) {
    if (vlmCfg.type === 'none') {
      return unavailable('vlmAnalyze', '未配置 VLM provider；评审官必须能看图（§10.4），否则审美门失效')
    }
    const apiKey = vlmCfg.apiKeyEnv ? env[vlmCfg.apiKeyEnv] : undefined
    if (vlmCfg.type === 'openai' && !apiKey) return keyMissing(vlmCfg.apiKeyEnv)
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
              ...imagePaths.map((p) => ({ type: 'image_url', image_url: { url: imageDataUrl(p) } })),
            ],
          }],
        }
      : { prompt, imagePaths, blindContext: safeContext, model: vlmCfg.model || undefined }
    const result = await postJson(vlmCfg.endpoint, body, { apiKey, timeoutMs: vlmCfg.timeoutMs })
    if (!result.ok) return result
    const content = result.data?.choices?.[0]?.message?.content ?? result.data?.content ?? result.data?.analysis ?? ''
    return { ok: true, provider: vlmCfg.type, content, blindContext: safeContext }
  }

  async function webResearch({ query, maxSources = 5 }) {
    if (webCfg.type === 'none') {
      return unavailable('webResearch', '未配置检索 provider；无来源时请降级为「无依据，属假设」，不得编造调研数据')
    }
    const apiKey = webCfg.apiKeyEnv ? env[webCfg.apiKeyEnv] : undefined
    const result = await postJson(webCfg.endpoint, { query, maxSources, model: webCfg.model || undefined }, {
      apiKey,
      timeoutMs: webCfg.timeoutMs,
    })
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
