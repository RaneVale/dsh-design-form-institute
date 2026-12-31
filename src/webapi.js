/**
 * 工作台 HTTP API（挂在 DSH webServer 上，供客户端工作台界面调用）。
 *
 * 前缀：/dsh-design-form-institute/api
 *   GET  /status    母文件夹状态、生图来源、模型列表、默认喜好、统计
 *   GET  /settings  设置详情（母文件夹 + 默认喜好 + 生图来源 + 生图模型列表）
 *   POST /settings  保存设置（含手动设置母文件夹与生图来源优先级）
 *   GET  /sources   扫描已安装插件中可用的生图工具
 *   GET  /assets    素材库（素材索引）
 *   GET  /projects  项目列表
 *   POST /generate  图片工作台生成（可选 sourceId 指定生图来源）
 *   GET  /file      读取素材文件（仅限母文件夹内图片）
 *
 * 注意：DSH webServer 的路由表以 path 为键（同一 path 只能注册一次，重复注册会抛错），
 * 因此每个 path 只注册一条路由，GET / POST 在 handler 内按 method 分发。
 */
import { accessSync, constants, createReadStream, existsSync, mkdirSync, statSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import {
  ASPECTS, RESOLUTIONS, sizeFor, listImageModels, enabledModelsSorted, pickImageModel, normalizeLibraryDir,
  listImageSources, enabledImageSources, pickImageSource,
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

const EMPTY_STATS = Object.freeze({ assets: 0, bySource: {}, projects: 0 })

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

/** 检查手动指定的母文件夹：不存在则尝试创建（仅在保存设置时），并确认可写。 */
function prepareLibraryDir(dir) {
  mkdirSync(dir, { recursive: true })
  const st = statSync(dir)
  if (!st.isDirectory()) throw new Error('路径不是文件夹')
  accessSync(dir, constants.W_OK)
}

export function createApi({ config, store, library, settingsStore, providers, imageRouter, version, now = () => new Date() }) {
  function currentSettings() {
    return settingsStore ? settingsStore.load() : { libraryDir: '', preferences: {}, imageModels: [], imageSources: [] }
  }

  function discoveredTools() {
    if (imageRouter && typeof imageRouter.discovered === 'function') return imageRouter.discovered()
    return []
  }

  function sourceSummary(settings) {
    return listImageSources(settings).map((s, i) => ({
      id: s.id, label: s.label, type: s.type, tool: s.tool, plugin: s.plugin,
      modelId: s.modelId, enabled: s.enabled, timeoutMs: s.timeoutMs, priority: i + 1,
    }))
  }

  function libraryInfo() {
    if (library && typeof library.resolve === 'function') return library.resolve()
    const ok = Boolean(library)
    return {
      ok,
      status: ok ? 'ready' : 'not-set',
      libraryDir: ok ? library.root : '',
      library: ok ? library : null,
      message: ok ? '' : '尚未设置母文件夹，请到「设置」填写路径并保存',
    }
  }

  function statusPayload() {
    const settings = currentSettings()
    const enabled = enabledModelsSorted(config, settings)
    const info = libraryInfo()
    return {
      ok: true,
      version,
      libraryDir: info.libraryDir,
      libraryReady: info.ok,
      libraryStatus: info.status,
      libraryMessage: info.message,
      workspaceProjectsRoot: store && store.baseRoot ? store.baseRoot : '',
      projectsRoot: info.library ? info.library.projectsRoot : '',
      workbenchRoot: info.library ? info.library.workbenchRoot : '',
      counts: info.library ? info.library.stats() : { ...EMPTY_STATS },
      preferences: settings.preferences,
      aspects: ASPECTS,
      resolutions: RESOLUTIONS,
      models: enabled.map((m) => ({
        id: m.id, label: m.label, model: m.model, type: m.type, priority: m.priority, origin: m.origin,
      })),
      sources: sourceSummary(settings),
      discoveredTools: discoveredTools(),
      fallback: settings.fallback !== false,
      configured: enabledImageSources(settings).length > 0,
    }
  }

  async function status() {
    return { status: 200, json: statusPayload() }
  }

  async function sources() {
    return {
      status: 200,
      json: {
        ok: true,
        discovered: discoveredTools(),
        sources: sourceSummary(currentSettings()),
      },
    }
  }

  async function getSettings() {
    const settings = currentSettings()
    const info = libraryInfo()
    return {
      status: 200,
      json: {
        ok: true,
        settings,
        allModels: listImageModels(config, settings),
        imageSources: sourceSummary(settings),
        discoveredTools: discoveredTools(),
        libraryDir: info.libraryDir,
        libraryReady: info.ok,
        libraryStatus: info.status,
        libraryMessage: info.message,
        workspaceProjectsRoot: store && store.baseRoot ? store.baseRoot : '',
        aspects: ASPECTS,
        resolutions: RESOLUTIONS,
      },
    }
  }

  async function saveSettings({ body }) {
    if (!settingsStore) return badRequest('SETTINGS_UNAVAILABLE', '设置存储不可用')
    const current = currentSettings()
    let dir
    try {
      dir = normalizeLibraryDir(body?.libraryDir !== undefined ? body.libraryDir : current.libraryDir)
    } catch (error) {
      return badRequest('INVALID_LIBRARY_DIR', error instanceof Error ? error.message : String(error))
    }
    if (dir) {
      try {
        prepareLibraryDir(dir)
      } catch (error) {
        return badRequest('INVALID_LIBRARY_DIR', `母文件夹不可用：${dir}（${error instanceof Error ? error.message : String(error)}）`)
      }
    }
    try {
      const saved = settingsStore.save({
        libraryDir: dir,
        preferences: body?.preferences ?? current.preferences,
        imageModels: Array.isArray(body?.imageModels) ? body.imageModels : current.imageModels,
        imageSources: Array.isArray(body?.imageSources) ? body.imageSources : current.imageSources,
        fallback: body?.fallback !== undefined ? body.fallback : current.fallback,
      })
      const info = libraryInfo()
      return {
        status: 200,
        json: {
          ok: true,
          settings: saved,
          libraryDir: info.libraryDir,
          libraryReady: info.ok,
          libraryStatus: info.status,
          libraryMessage: info.message,
        },
      }
    } catch (error) {
      return badRequest('INVALID_SETTINGS', error instanceof Error ? error.message : String(error))
    }
  }

  async function assets({ query }) {
    const source = query?.source ?? ''
    const info = libraryInfo()
    return {
      status: 200,
      json: {
        ok: true,
        libraryReady: info.ok,
        libraryDir: info.libraryDir,
        libraryMessage: info.message,
        assets: info.library ? info.library.listAssets({ source }) : [],
        counts: info.library ? info.library.stats() : { ...EMPTY_STATS },
      },
    }
  }

  async function projects() {
    const info = libraryInfo()
    return {
      status: 200,
      json: {
        ok: true,
        libraryReady: info.ok,
        libraryMessage: info.message,
        projects: info.library
          ? info.library.listProjects().map((p) => ({ name: p.name, folder: p.folder, updatedAt: p.updatedAt }))
          : [],
      },
    }
  }

  async function generate({ body }) {
    const info = libraryInfo()
    if (!info.ok) {
      return badRequest(info.status === 'not-set' ? 'LIBRARY_NOT_SET' : 'LIBRARY_NOT_FOUND', info.message, 400)
    }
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
    const sourceId = typeof body?.sourceId === 'string' && body.sourceId.trim() ? body.sourceId.trim() : ''
    if (sourceId && !pickImageSource(settings, sourceId)) {
      return badRequest('SOURCE_NOT_FOUND', `找不到或已停用生图来源「${sourceId}」`)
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
      // 工作台归入项目：写入母文件夹下的项目子文件夹（<时间>_<项目名>），与对话所在工作区相互独立
      const projectDir = info.library.ensureProjectFolder(projectName)
      projectFolder = basename(projectDir)
      targetDir = join(projectDir, '05_效果图')
      source = 'project'
      group = projectFolder
      backupDir = join(info.library.assetsRoot, 'project', projectFolder, '05_效果图')
    } else {
      const batch = info.library.createWorkbenchBatch(title || prompt.slice(0, 16))
      targetDir = batch.dir
      source = 'workbench'
      group = batch.folder
      backupDir = batch.backupDir
    }

    const firstPath = uniqueTarget(targetDir, `工作台_${stamp}${projectName ? '' : '_' + (title ? title.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 20) : '生图')}.png`)
    const genArgs = { prompt, negativePrompt, outputPath: firstPath, size, n: count, seed, modelId, aspect, resolution, sourceId }
    let result
    if (imageRouter && typeof imageRouter.generate === 'function') {
      result = await imageRouter.generate(genArgs)
    } else {
      const fallbackModel = pickImageModel(config, settings, modelId)
      if (!fallbackModel) {
        return badRequest('PROVIDER_NOT_CONFIGURED', '未配置可用的生图模型：请到「设置」添加生图模型 API，或在 cordis.patch.yml 配置 providers.imageGenerate')
      }
      result = await providers.imageGenerate({ ...genArgs, modelId: fallbackModel.id })
    }
    if (!result.ok) {
      const status = ['PROVIDER_NOT_CONFIGURED', 'PROVIDER_KEY_MISSING', 'SOURCE_NOT_CONFIGURED', 'SOURCE_NOT_FOUND', 'PLUGIN_TOOL_NOT_FOUND', 'PLUGIN_TOOL_INCOMPATIBLE'].includes(result.error) ? 400 : 502
      return badRequest(result.error ?? 'GENERATE_FAILED', result.message ?? '生成失败', status)
    }

    const entries = []
    for (const img of result.images ?? []) {
      if (!img.saved || !img.outputPath || !existsSync(img.outputPath)) continue
      try {
        const entry = info.library.addAsset({
          absFile: img.outputPath,
          copyTo: backupDir,
          source,
          group,
          project: projectName || null,
          prompt,
          negativePrompt,
          model: result.model || result.modelLabel || '',
          provider: result.provider || '',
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
        model: {
          id: result.sourceId || result.modelId || '',
          label: result.modelLabel || result.model || '',
          model: result.model || '',
          sourceType: result.sourceType || 'builtin',
          tool: result.tool || '',
        },
        provider: result.provider,
        size: result.size,
        attempts: result.attempts || [],
        count: entries.length,
        group,
        source,
        project: projectName || null,
        projectFolder,
      },
    }
  }

  async function file({ query, res }) {
    const info = libraryInfo()
    let abs = null
    if (info.library) {
      if (query?.id) {
        const asset = info.library.getAsset(query.id)
        if (asset) abs = info.library.resolveSafeFile(asset.file)
      } else if (query?.path) {
        abs = info.library.resolveSafeFile(query.path)
      }
    }
    if (!abs) {
      return { status: 404, json: { ok: false, error: 'NOT_FOUND', message: '素材不存在、母文件夹未设置或路径不被允许' } }
    }
    const ext = extname(abs).toLowerCase()
    if (!IMAGE_EXTS.has(ext)) {
      return { status: 404, json: { ok: false, error: 'NOT_FOUND', message: '不是受支持的图片' } }
    }
    let size
    try { size = statSync(abs).size } catch {
      return { status: 404, json: { ok: false, error: 'NOT_FOUND', message: '素材文件已不存在' } }
    }
    res.writeHead(200, {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      'content-length': String(size),
      'cache-control': 'private, max-age=30',
    })
    createReadStream(abs).on('error', () => { if (!res.writableEnded) res.destroy() }).pipe(res)
    return { handled: true }
  }

  return { status, getSettings, saveSettings, sources, assets, projects, generate, file, statusPayload }
}

/**
 * 把工作台 API 挂到 DSH webServer 上。宿主没有 webServer（如 headless / sdk-minimal）时静默跳过。
 * 每个 path 只注册一条路由（GET/POST 在 handler 内分发），单条注册失败不影响其它路由。
 * 返回 disposer 数组。
 */
export function registerWebApi(ctx, deps) {
  const disposers = []
  const webServer = ctx?.webServer
  if (!webServer || typeof webServer.register !== 'function') return disposers
  const api = createApi(deps)
  const routes = [
    { path: '/status', handlers: { GET: api.status } },
    { path: '/settings', handlers: { GET: api.getSettings, POST: api.saveSettings } },
    { path: '/sources', handlers: { GET: api.sources } },
    { path: '/assets', handlers: { GET: api.assets } },
    { path: '/projects', handlers: { GET: api.projects } },
    { path: '/generate', handlers: { POST: api.generate } },
    { path: '/file', handlers: { GET: api.file } },
  ]

  for (const route of routes) {
    const fullPath = `${API_PREFIX}${route.path}`
    const allow = Object.keys(route.handlers).join(', ')
    try {
      const dispose = webServer.register({
        kind: 'exact',
        path: fullPath,
        handler: async (req, res) => {
          try {
            const method = String(req.method ?? 'GET').toUpperCase()
            const handler = route.handlers[method]
            if (typeof handler !== 'function') {
              res.writeHead(405, { allow, 'content-type': 'application/json; charset=utf-8' })
              res.end(JSON.stringify({ ok: false, error: 'METHOD_NOT_ALLOWED' }))
              return
            }
            if (method === 'POST' && !sameOrigin(req)) {
              sendJson(res, 403, { ok: false, error: 'UNTRUSTED_ORIGIN', message: '请求来源不受信任' })
              return
            }
            const url = new URL(req.url ?? fullPath, 'http://localhost')
            const query = Object.fromEntries(url.searchParams)
            const body = method === 'POST' ? await readJsonBody(req) : undefined
            const result = await handler({ query, body, req, res })
            if (res.writableEnded || result?.handled) return
            sendJson(res, result?.status ?? 200, result?.json ?? result ?? {})
          } catch (error) {
            if (res.writableEnded || res.headersSent) return
            sendJson(res, error?.status ?? 500, {
              ok: false,
              error: error?.code ?? 'INTERNAL_ERROR',
              message: error instanceof Error ? error.message : String(error),
            })
          }
        },
      })
      if (typeof dispose === 'function') disposers.push(dispose)
    } catch { /* 单条路由冲突/失败不阻断其余路由 */ }
  }
  return disposers
}
