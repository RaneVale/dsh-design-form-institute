/**
 * 项目产物与状态持久化（§9 目录结构 / P8 只出新文件不覆盖源文件）。
 *
 * 所有面向用户的 Markdown / 图片产物均通过 safeWrite 写入：
 * 目标已存在时默认拒绝覆盖，返回 { ok:false, reason:'FILE_EXISTS' }。
 * 仅插件自有的 state/*.json 与 11_项目纪要.md（追加写）允许更新。
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync, appendFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'

export const PROJECT_DIRS = Object.freeze([
  '04_方向草图',
  '05_效果图',
  '06_方案卡',
  '07_评审报告',
  '08_修改记录',
  '09_定稿提案包',
  'state',
])

export const PROJECT_FILES = Object.freeze([
  '00_项目卡.md',
  '01_项目审视卡.md',
  '02_设计简报_v1.md',
  '03_风格定位_DNA.md',
  '10_交接说明.md',
  '11_项目纪要.md',
])

export function sanitizeProjectName(name) {
  const cleaned = String(name ?? '').trim()
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '-')
    .replace(/^\.+/, '')
    .replace(/\s+/g, '_')
    .slice(0, 80)
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new Error('项目名不能为空或非法')
  }
  return cleaned
}

function assertInside(base, target) {
  const relative = resolve(target).slice(resolve(base).length)
  if (relative !== '' && !relative.startsWith(sep)) {
    throw new Error('路径越界，拒绝写入')
  }
}

export function createStore({ root = 'projects', config = {}, cwd = process.cwd(), projectDirResolver = null } = {}) {
  const baseRoot = isAbsolute(root) ? resolve(root) : resolve(cwd, root)

  function projectDir(project) {
    // 母文件夹模式下由 library 统一分配项目子文件夹（<时间>_<项目名>）
    if (typeof projectDirResolver === 'function') return resolve(projectDirResolver(project))
    return join(baseRoot, sanitizeProjectName(project))
  }

  function ensureProject(project) {
    const dir = projectDir(project)
    mkdirSync(dir, { recursive: true })
    for (const sub of PROJECT_DIRS) mkdirSync(join(dir, sub), { recursive: true })
    // 只建目录，不预建占位文件：保证首次 safeWrite 能写入，之后拒绝覆盖（P8）
    return dir
  }

  function safeWrite(project, relPath, content, { overwrite = false } = {}) {
    const dir = ensureProject(project)
    const target = resolve(dir, relPath)
    assertInside(dir, target)
    if (existsSync(target) && !overwrite) {
      return { ok: false, reason: 'FILE_EXISTS', path: target }
    }
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, String(content), 'utf8')
    return { ok: true, created: true, path: target }
  }

  function writeState(project, name, data) {
    if (!/^[a-z0-9_-]+$/.test(name)) throw new Error('非法 state 文件名')
    const target = join(projectDir(project), 'state', `${name}.json`)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, JSON.stringify(data, null, 2) + '\n', 'utf8')
    return target
  }

  function readState(project, name, fallback = null) {
    if (!/^[a-z0-9_-]+$/.test(name)) throw new Error('非法 state 文件名')
    const target = join(projectDir(project), 'state', `${name}.json`)
    if (!existsSync(target)) return fallback
    try {
      return JSON.parse(readFileSync(target, 'utf8'))
    } catch {
      return fallback
    }
  }

  function appendLog(project, relPath, line) {
    const dir = ensureProject(project)
    const target = resolve(dir, relPath)
    assertInside(dir, target)
    mkdirSync(dirname(target), { recursive: true })
    appendFileSync(target, `${line}\n`, 'utf8')
    return target
  }

  function recordDecision(project, { gate, signer = '发起人', decision, detail = '', resolution = '', extra = {} }) {
    const stamp = new Date().toISOString()
    const line = [
      `- [${stamp}] 门 ${gate} | 签署人：${signer} | 决议：${decision}`,
      detail ? `  - 依据：${detail}` : '',
      resolution ? `  - 结论：${resolution}` : '',
      Object.keys(extra).length ? `  - 附注：${JSON.stringify(extra)}` : '',
    ].filter(Boolean).join('\n')
    appendLog(project, '11_项目纪要.md', line)
    const decisions = readState(project, 'decisions', { gates: [] })
    decisions.gates.push({ gate, signer, decision, detail, resolution, at: stamp, ...extra })
    writeState(project, 'decisions', decisions)
    return { at: stamp, line }
  }

  function getBudget(project) {
    return readState(project, 'budget', {
      images: 0,
      subagents: 0,
      autoReworkRounds: 0,
      revisionRounds: 0,
      totalReworkRounds: 0,
    })
  }

  function consumeBudget(project, key, amount = 1) {
    const budget = getBudget(project)
    const current = Number(budget[key] ?? 0)
    const limit = Number(config[`max${key[0].toUpperCase()}${key.slice(1)}`] ?? Infinity)
    if (current + amount > limit) {
      return { ok: false, key, current, limit, reason: 'BUDGET_EXCEEDED' }
    }
    budget[key] = current + amount
    writeState(project, 'budget', budget)
    return { ok: true, key, current: budget[key], limit }
  }

  return {
    baseRoot,
    projectDir,
    ensureProject,
    safeWrite,
    writeState,
    readState,
    appendLog,
    recordDecision,
    getBudget,
    consumeBudget,
  }
}
