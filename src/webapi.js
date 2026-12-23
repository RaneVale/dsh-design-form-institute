/**
 * 工作台 HTTP API（挂在 DSH webServer 上，供客户端工作台界面调用）。
 *
 * 前缀：/dsh-design-form-institute/api
 *   GET  /status    母文件夹、模型列表、默认喜好、统计
 *   GET  /settings  设置详情（默认喜好 + 生图模型列表）
 *   POST /settings  保存设置
 *   GET  /assets    素材库（素材索引）
 *   GET  /projects  项目列表
 *   POST /generate  图片工作台生成
 *   GET  /file      读取素材文件（仅限母文件夹内图片）
 */
import { createReadStream, existsSync, statSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import {
  ASPECTS, RESOLUTIONS, sizeFor, listImageModels, enabledModelsSorted, pickImageModel,
} from './settings.js'
import { IMAGE_EXTS, formatStamp } from './library.js'

export const API_PREFIX = '/dsh-design-form-institute/api'

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
}

export function sendJson(res, status, data) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(body)
}

export async function readJsonBody(req, limit = 1024 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) {
      const error = new Error('请求体过大')
      error.status = 413
      throw error
    }
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  const text = Buffer.concat(chunks).toString('utf8')
  try {
    return JSON.parse(text)
  } catch {
    const error = new Error('请求体不是合法 JSON')
    error.status = 400
    throw error
  }
}

function sameOrigin(req) {
  const origin = req.headers?.origin
  const host = req.headers?.host
  if (!origin) return true
  if (!host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

function uniqueTarget(dir, name) {
  const ext = extname(name)
  const stem = name.slice(0, name.length - ext.length)
  let candidate = join(dir, name)
  let n = 2
  while (existsSync(candidate)) {
    candidate = join(dir, `${stem}-${n}${ext}`)
    n++
  }
  return candidate
}

function badRequest(error, message, status = 400) {
  return { status, json: { ok: false, error, message } }
}

export function createApi({ config, store, library, settingsStore, providers, version, now = () => new Date() }) {
  function currentSettings() {
    return settingsStore ? settingsStore.load() : { preferences: {}, imageModels: [] }
  }

  function statusPayload() {
    const settings = currentSettings()
    const enabled = enabledModelsSorted(config, settings)
    return {
      ok: true,
      version,
      libraryDir: library.root,
      projectsRoot: library.projectsRoot,
      workbenchRoot: library.workbenchRoot,
      counts: library.stats(),
      preferences: settings.preferences,
      aspects: ASPECTS,
      resolutions: RESOLUTIONS,
      models: enabled.map((m) => ({
        id: m.id, label: m.label, model: m.model, type: m.type, priority: m.priority, origin: m.origin,
      })),
      configured: enabled.length > 0,
    }
  }

  async function status() {
    return { status: 200, json: statusPayload() }
  }

  async function getSettings() {
    const settings = currentSettings()
    return {
      status: 200,
      json: {
        ok: true,
        settings,
        allModels: listImageModels(config, settings),
        libraryDir: library.root,
        aspects: ASPECTS,
        resolutions: RESOLUTIONS,
      },
    }
  }

  async function saveSettings({ body }) {
    if (!settingsStore) return badRequest('SETTINGS_UNAVAILABLE', '设置存储不可用')
    try {
      const saved = settingsStore.save({
        preferences: body?.preferences ?? currentSettings().preferences,
        imageModels: Array.isArray(body?.imageModels) ? body.imageModels : currentSettings().imageModels,
      })
      return { status: 200, json: { ok: true, settings: saved } }
    } catch (error) {
      return badRequest('INVALID_SETTINGS', error instanceof Error ? error.message : String(error))
    }
  }

  async function assets({ query }) {
    const source = query?.source ?? ''
    return { status: 200, json: { ok: true, assets: library.listAssets({ source }), counts: library.stats() } }
  }

  async function projects() {
    return {
      status: 200,
      json: {
        ok: true,
        projects: library.listProjects().map((p) => ({ name: p.name, folder: p.folder, updatedAt: p.updatedAt })),
      },
    }
  }

  async function generate({ body }) {
    const settings = currentSettings()
    const prefs = settings.preferences ?? {}
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : ''
    if (!prompt) return badRequest('EMPTY_PROMPT', '提示词不能为空')
    if (prompt.length > 6000) return badRequest('PROMPT_TOO_LONG', '提示词不能超过 6000 字')

    const aspect = ASPECTS.includes(body?.aspect) ? body.aspect : (prefs.aspect ?? '1:1')
    const resolution = RESOLUTIONS.includes(body?.resolution) ? body.resolution : (prefs.resolution ?? '1K')
    let count = Number.isInteger(body?.count) ? body.count : (prefs.count ?? 1)
    count = Math.min(4, Math.max(1, count))
    const negativePrompt = typeof body?.negativePrompt === 'string' ? body.negativePrompt : (prefs.negativePrompt ?? '')
    const seed = body?.seed ?? null
    const modelId = typeof body?.modelId === 'string' ? body.modelId : (prefs.defaultModelId ?? '')

    const model = pickImageModel(config, settings, modelId)
    if (!model) {
      return badRequest('PROVIDER_NOT_CONFIGURED', '未配置可用的生图模型：请到「设置」添加生图模型 API，或在 cordis.patch.yml 配置 providers.imageGenerate')
    }

    const size = sizeFor(aspect, resolution)
    const stamp = formatStamp(now(), true)
    const projectName = typeof body?.project === 'string' && body.project.trim() ? body.project.trim() : ''
    const title = typeof body?.title === 'string' ? body.title.trim() : ''

    let targetDir
    let source
    let group
    let backupDir
    let projectFolder = null
    if (projectName) {
      const projectDir = store.ensureProject(projectName)
      projectFolder = basename(projectDir)
      targetDir = join(projectDir, '05_效果图')
      source = 'project'
      group = projectFolder
      backupDir = join(library.assetsRoot, 'project', projectFolder, '05_效果图')
    } else {
      const batch = library.createWorkbenchBatch(title || prompt.slice(0, 16))
      targetDir = batch.dir
      source = 'workbench'
      group = batch.folder
      backupDir = batch.backupDir
    }

    const firstPath = uniqueTarget(targetDir, `工作台_${stamp}${projectName ? '' : '_' + (title ? title.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 20) : '生图')}.png`)
    const result = await providers.imageGenerate({
      prompt,
      negativePrompt,
      outputPath: firstPath,
      size,
      n: count,
      seed,
      modelId: model.id,
      aspect,
      resolution,
    })
    if (!result.ok) {
      const status = result.error === 'PROVIDER_NOT_CONFIGURED' || result.error === 'PROVIDER_KEY_MISSING' ? 400 : 502
      return badRequest(result.error ?? 'GENERATE_FAILED', result.message ?? '生成失败', status)
    }

    const entries = []
    for (const img of result.images ?? []) {
      if (!img.saved || !img.outputPath || !existsSync(img.outputPath)) continue
      try {
        const entry = library.addAsset({
          absFile: img.outputPath,
          copyTo: backupDir,
          source,
          group,
          project: projectName || null,
          prompt,
          negativePrompt,
          model: result.model || model.model || '',
          provider: result.provider || model.type,
          aspect,
          resolution,
          seed,
          note: projectName ? '图片工作台 · 归入项目' : '图片工作台 · 独立生成',
        })
        entries.push(entry)
      } catch { /* 单张备份失败不影响其余 */ }
    }
    if (!entries.length) {
      return badRequest('NOT_SAVED', 'provider 返回了结果，但既没有 b64_json 也没有可下载的图片地址，未能落盘', 502)
    }
    return {
      status: 200,
      json: {
        ok: true,
        assets: entries,
        model: { id: model.id, label: model.label, model: result.model || model.model || '' },
        provider: result.provider,
        size: result.size,
        count: entries.length,
        group,
        source,
        project: projectName || null,
        projectFolder,
      },
    }
  }

  async function file({ query, res }) {
    let abs = null
    if (query?.id) {
      const asset = library.getAsset(query.id)
      if (asset) abs = library.resolveSafeFile(asset.file)
    } else if (query?.path) {
      abs = library.resolveSafeFile(query.path)
    }
    if (!abs) {
      return { status: 404, json: { ok: false, error: 'NOT_FOUND', message: '素材不存在或路径不被允许' } }
    }
    const ext = extname(abs).toLowerCase()
    if (!IMAGE_EXTS.has(ext)) {
      return { status: 404, json: { ok: false, error: 'NOT_FOUND', message: '不是受支持的图片' } }
    }
    const st = statSync(abs)
    res.writeHead(200, {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      'content-length': String(st.size),
      'cache-control': 'private, max-age=30',
    })
    createReadStream(abs).pipe(res)
    return { handled: true }
  }

  return { status, getSettings, saveSettings, assets, projects, generate, file, statusPayload }
}

/**
 * 把工作台 API 挂到 DSH webServer 上。宿主没有 webServer（如 headless / sdk-minimal）时静默跳过。
 * 返回 disposer 数组。
 */
export function registerWebApi(ctx, deps) {
  const disposers = []
  const webServer = ctx?.webServer
  if (!webServer || typeof webServer.register !== 'function') return disposers
  const api = createApi(deps)
  const routes = [
    { method: 'GET', path: '/status', handler: api.status },
    { method: 'GET', path: '/settings', handler: api.getSettings },
    { method: 'POST', path: '/settings', handler: api.saveSettings },
    { method: 'GET', path: '/assets', handler: api.assets },
    { method: 'GET', path: '/projects', handler: api.projects },
    { method: 'POST', path: '/generate', handler: api.generate },
    { method: 'GET', path: '/file', handler: api.file },
  ]

  for (const route of routes) {
    const fullPath = `${API_PREFIX}${route.path}`
    const dispose = webServer.register({
      kind: 'exact',
      path: fullPath,
      handler: async (req, res) => {
        try {
          if (req.method !== route.method) {
            res.writeHead(405, { allow: route.method, 'content-type': 'application/json; charset=utf-8' })
            res.end(JSON.stringify({ ok: false, error: 'METHOD_NOT_ALLOWED' }))
            return
          }
          if (route.method === 'POST' && !sameOrigin(req)) {
            sendJson(res, 403, { ok: false, error: 'UNTRUSTED_ORIGIN', message: '请求来源不受信任' })
            return
          }
          const url = new URL(req.url ?? fullPath, 'http://localhost')
          const query = Object.fromEntries(url.searchParams)
          const body = route.method === 'POST' ? await readJsonBody(req) : undefined
          const result = await route.handler({ query, body, req, res })
          if (res.writableEnded || result?.handled) return
          sendJson(res, result?.status ?? 200, result?.json ?? result ?? {})
        } catch (error) {
          if (res.writableEnded) return
          sendJson(res, error?.status ?? 500, {
            ok: false,
            error: error?.code ?? 'INTERNAL_ERROR',
            message: error instanceof Error ? error.message : String(error),
          })
        }
      },
    })
    if (typeof dispose === 'function') disposers.push(dispose)
  }
  return disposers
}
