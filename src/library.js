/**
 * 母文件夹与素材库。
 *
 * 插件所有生成文件统一落在母文件夹（手动设置的 libraryDir，没有默认路径）：
 *
 *   <母文件夹>/
 *     projects/<YYYYMMDD-HHmm>_<项目名>/    对话 / 工作流项目产出（时间 + 项目名）
 *     workbench/<YYYYMMDD-HHmm>_<主题>/     图片工作台独立生成的批次
 *     library/                              素材库（备份区，只读浏览）
 *       index.json                          素材索引（元数据 + 相对路径）
 *       workbench/<批次>/...                工作台生成文件
 *       project/<项目目录>/...              工作台归入项目时的副本
 *       chat/<项目目录>/...                 对话 / 工作流产出的自动备份
 *
 * 只做新增与索引，不覆盖已有文件（P8）。
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { resolveDshHome } from './config.js'
import { sanitizeProjectName } from './state.js'

export const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif'])

export function formatStamp(date = new Date(), withSeconds = false) {
  const p = (n, width = 2) => String(n).padStart(width, '0')
  const base = `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}`
  return withSeconds ? `${base}${p(date.getSeconds())}` : base
}

/** 插件数据目录（只放 settings.json，与用户手动指定的母文件夹无关）。 */
export function resolvePluginDataDir(env = process.env) {
  return join(resolveDshHome(env), 'design-form-institute')
}

function toPosix(p) {
  return p.split(sep).join('/')
}

function uniquePath(dir, name) {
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

function readJson(file, fallback) {
  if (!existsSync(file)) return fallback
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

function writeJsonAtomic(file, data) {
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8')
  renameSync(tmp, file)
}

export function createLibrary({ libraryDir, projectsRoot, now = () => new Date() } = {}) {
  if (!libraryDir) throw new Error('createLibrary: 缺少 libraryDir')
  const root = resolve(libraryDir)
  const projects = resolve(projectsRoot ?? join(root, 'projects'))
  const workbench = join(root, 'workbench')
  const assetsRoot = join(root, 'library')
  const indexFile = join(assetsRoot, 'index.json')
  const projectsMapFile = join(projects, '.projects.json')

  function ensureDirs() {
    for (const d of [root, projects, workbench, assetsRoot, join(assetsRoot, 'workbench'), join(assetsRoot, 'chat'), join(assetsRoot, 'project')]) {
      mkdirSync(d, { recursive: true })
    }
  }
  ensureDirs()

  // ---------- 项目文件夹：<时间>_<项目名> ----------

  function loadProjectMap() {
    const data = readJson(projectsMapFile, { version: 1, projects: {} })
    if (!data || typeof data !== 'object' || !data.projects || typeof data.projects !== 'object') {
      return { version: 1, projects: {} }
    }
    return data
  }

  function saveProjectMap(map) {
    writeJsonAtomic(projectsMapFile, map)
  }

  /**
   * 返回项目对应的项目子文件夹（绝对路径）。
   * 首次创建时生成 `<YYYYMMDD-HHmm>_<项目名>` 目录并写入映射；之后同一项目复用该目录。
   */
  function ensureProjectFolder(project) {
    const key = String(project ?? '').trim()
    const safe = sanitizeProjectName(key)
    const map = loadProjectMap()
    const mapped = typeof map.projects[key] === 'string' ? map.projects[key]
      : (typeof map.projects[safe] === 'string' ? map.projects[safe] : '')
    if (mapped && !mapped.includes('..') && !isAbsolute(mapped)) {
      const dir = join(projects, mapped)
      mkdirSync(dir, { recursive: true })
      if (!map.projects[key]) { map.projects[key] = mapped; saveProjectMap(map) }
      return dir
    }
    // 兼容旧版目录（projects/<项目名>），存在则沿用
    const legacy = join(projects, safe)
    let folder
    if (existsSync(legacy)) {
      folder = safe
    } else {
      // 同一分钟内重建同名映射时复用既有目录
      folder = `${formatStamp(now())}_${safe}`
    }
    const dir = join(projects, folder)
    mkdirSync(dir, { recursive: true })
    map.projects[key] = folder
    map.projects[safe] = map.projects[safe] ?? folder
    saveProjectMap(map)
    return dir
  }

  function listProjects() {
    const map = loadProjectMap()
    const seen = new Set()
    const out = []
    for (const [name, folder] of Object.entries(map.projects)) {
      if (seen.has(folder)) continue
      seen.add(folder)
      const dir = join(projects, folder)
      if (!existsSync(dir)) continue
      out.push({ name, folder, dir, createdAt: statSync(dir).birthtime?.toISOString?.() ?? null, updatedAt: statSync(dir).mtime.toISOString() })
    }
    return out.sort((a, b) => String(b.folder).localeCompare(String(a.folder)))
  }

  // ---------- 工作台批次 ----------

  function createWorkbenchBatch(title) {
    const stamp = formatStamp(now())
    let label = '未命名'
    try {
      label = title && String(title).trim() ? sanitizeProjectName(title) : '未命名'
    } catch {
      label = '未命名'
    }
    let folder = `${stamp}_${label}`
    let n = 2
    while (existsSync(join(workbench, folder))) {
      folder = `${stamp}-${n}_${label}`
      n++
    }
    const dir = join(workbench, folder)
    const backupDir = join(assetsRoot, 'workbench', folder)
    mkdirSync(dir, { recursive: true })
    mkdirSync(backupDir, { recursive: true })
    return { folder, dir, backupDir }
  }

  // ---------- 素材库索引 ----------

  function loadIndex() {
    const data = readJson(indexFile, null)
    if (!data || !Array.isArray(data.assets)) return { version: 1, updatedAt: null, assets: [] }
    return data
  }

  function saveIndex(index) {
    index.updatedAt = now().toISOString()
    writeJsonAtomic(indexFile, index)
  }

  function relToRoot(abs) {
    return toPosix(relative(root, abs))
  }

  function isInsideRoot(abs) {
    const rel = relative(root, abs)
    return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
  }

  function describeFile(abs, ext) {
    let width = null
    let height = null
    try {
      const bytes = readFileSync(abs)
      if (ext === '.png' && bytes.length > 24 && bytes.toString('ascii', 1, 4) === 'PNG') {
        width = bytes.readUInt32BE(16)
        height = bytes.readUInt32BE(20)
      }
    } catch { /* 读尺寸失败不影响索引 */ }
    let size = 0
    try { size = statSync(abs).size } catch { /* ignore */ }
    return { size, width, height }
  }

  /**
   * 把一个文件登记进素材库。copyTo 指定备份目录（绝对路径）时先把文件复制进去，
   * 之后索引记录的是素材库内的副本；不指定时直接索引原文件（须在母文件夹内）。
   */
  function addAsset({ absFile, copyTo = null, source, group = '', project = null, prompt = '', negativePrompt = '', model = '', provider = '', aspect = '', resolution = '', seed = null, note = '' }) {
    if (!existsSync(absFile)) throw new Error(`素材文件不存在: ${absFile}`)
    const name = basename(absFile)
    const ext = extname(name).toLowerCase()
    if (!IMAGE_EXTS.has(ext)) throw new Error(`不支持的素材类型: ${ext || '(无扩展名)'}`)
    let stored = absFile
    if (copyTo) {
      // 先校验备份目录在母文件夹内，再落盘，避免越界复制留下垃圾文件
      if (!isInsideRoot(resolve(copyTo))) throw new Error('素材备份目录必须位于插件母文件夹内')
      mkdirSync(copyTo, { recursive: true })
      const dest = uniquePath(copyTo, name)
      copyFileSync(absFile, dest)
      stored = dest
    }
    if (!isInsideRoot(stored)) throw new Error('素材必须位于插件母文件夹内')
    const meta = describeFile(stored, ext)
    const entry = {
      id: `a_${now().getTime().toString(36)}_${randomUUID().slice(0, 8)}`,
      createdAt: now().toISOString(),
      source,                 // workbench | project | chat
      name: basename(stored),
      file: relToRoot(stored), // 相对母文件夹的 posix 路径
      ext,
      size: meta.size,
      width: meta.width,
      height: meta.height,
      group,                  // 批次目录名 / 项目目录名
      project: project ?? null,
      prompt: String(prompt ?? ''),
      negativePrompt: String(negativePrompt ?? ''),
      model: String(model ?? ''),
      provider: String(provider ?? ''),
      aspect: String(aspect ?? ''),
      resolution: String(resolution ?? ''),
      seed: seed ?? null,
      note: String(note ?? ''),
    }
    const index = loadIndex()
    index.assets.push(entry)
    saveIndex(index)
    return entry
  }

  function listAssets({ source = '', limit = 500 } = {}) {
    const index = loadIndex()
    const items = index.assets
      .filter((a) => (!source || source === 'all' ? true : a.source === source))
      .slice()
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    return items.slice(0, limit)
  }

  function getAsset(id) {
    return loadIndex().assets.find((a) => a.id === id) ?? null
  }

  /** 把素材库内的相对路径解析为绝对路径；只允许 library / projects / workbench 子目录。 */
  function resolveSafeFile(relPath) {
    const rel = String(relPath ?? '').replace(/\\/g, '/').replace(/^\/+/, '')
    if (!rel || rel.includes('..') || rel.includes('\0')) return null
    const abs = resolve(root, rel)
    if (!isInsideRoot(abs)) return null
    const first = rel.split('/')[0]
    if (!['library', 'projects', 'workbench'].includes(first)) return null
    const ext = extname(abs).toLowerCase()
    if (!IMAGE_EXTS.has(ext)) return null
    if (!existsSync(abs)) return null
    return abs
  }

  function stats() {
    const index = loadIndex()
    const bySource = {}
    for (const a of index.assets) bySource[a.source] = (bySource[a.source] ?? 0) + 1
    return { assets: index.assets.length, bySource, projects: listProjects().length }
  }

  return {
    root,
    projectsRoot: projects,
    workbenchRoot: workbench,
    assetsRoot,
    indexFile,
    ensureDirs,
    ensureProjectFolder,
    listProjects,
    createWorkbenchBatch,
    addAsset,
    listAssets,
    getAsset,
    resolveSafeFile,
    stats,
  }
}

/**
 * 母文件夹服务：按设置里手动填写的 libraryDir 惰性解析当前母文件夹。
 *
 * - 未设置（settings.libraryDir 为空）：status='not-set'，不落任何文件，提示去设置；
 * - 已设置但路径不存在 / 不是目录 / 不可写：status='missing'，提示重新指定；
 * - 可用：status='ready'，返回（并缓存）对应的 library。
 * 设置保存后无需重建：下次 resolve() 发现路径变化会自动切换。
 */
export function createLibraryService({ settingsStore, projectsDir = 'projects', now = () => new Date() } = {}) {
  let cached = null
  let cachedRoot = ''

  function configuredDir() {
    if (!settingsStore || typeof settingsStore.load !== 'function') return ''
    try {
      const data = settingsStore.load()
      return typeof data.libraryDir === 'string' ? data.libraryDir.trim() : ''
    } catch {
      return ''
    }
  }

  function fail(status, libraryDir, message) {
    cached = null
    cachedRoot = ''
    return { ok: false, status, libraryDir, library: null, message }
  }

  function inspect() {
    const dir = configuredDir()
    if (!dir) return fail('not-set', '', '尚未设置母文件夹，请到「设置」填写路径并保存')
    if (cached && cachedRoot === dir) {
      try {
        if (statSync(dir).isDirectory()) {
          return { ok: true, status: 'ready', libraryDir: cached.root, library: cached, message: '' }
        }
      } catch { /* 目录被删除或替换，重新检查 */ }
    }
    let stat = null
    try { stat = statSync(dir) } catch { stat = null }
    if (!stat || !stat.isDirectory()) {
      return fail('missing', dir, `找不到母文件夹：${dir}，请到「设置」重新指定路径`)
    }
    try {
      const root = isAbsolute(projectsDir) ? resolve(projectsDir) : resolve(dir, projectsDir)
      const library = createLibrary({ libraryDir: dir, projectsRoot: root, now })
      cached = library
      cachedRoot = dir
      return { ok: true, status: 'ready', libraryDir: library.root, library, message: '' }
    } catch (error) {
      return fail('missing', dir, `母文件夹不可用：${dir}（${error instanceof Error ? error.message : String(error)}）`)
    }
  }

  function requireLibrary() {
    const info = inspect()
    if (!info.ok) {
      const error = new Error(info.message)
      error.code = info.status === 'not-set' ? 'LIBRARY_NOT_SET' : 'LIBRARY_NOT_FOUND'
      throw error
    }
    return info.library
  }

  function emptyStats() {
    return { assets: 0, bySource: {}, projects: 0 }
  }

  return {
    resolve: inspect,
    ensureProjectFolder(project) { return requireLibrary().ensureProjectFolder(project) },
    createWorkbenchBatch(title) { return requireLibrary().createWorkbenchBatch(title) },
    addAsset(input) { return requireLibrary().addAsset(input) },
    listAssets(options) { const lib = inspect().library; return lib ? lib.listAssets(options) : [] },
    listProjects() { const lib = inspect().library; return lib ? lib.listProjects() : [] },
    getAsset(id) { const lib = inspect().library; return lib ? lib.getAsset(id) : null },
    resolveSafeFile(relPath) { const lib = inspect().library; return lib ? lib.resolveSafeFile(relPath) : null },
    stats() { const lib = inspect().library; return lib ? lib.stats() : emptyStats() },
    get library() { const lib = inspect().library; return lib || null },
    get root() { return inspect().libraryDir },
    get status() { return inspect().status },
    get projectsRoot() { const lib = inspect().library; return lib ? lib.projectsRoot : '' },
    get workbenchRoot() { const lib = inspect().library; return lib ? lib.workbenchRoot : '' },
    get assetsRoot() { const lib = inspect().library; return lib ? lib.assetsRoot : '' },
    get indexFile() { const lib = inspect().library; return lib ? lib.indexFile : '' },
  }
}
