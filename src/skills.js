/**
 * 11 个 SKILL.md 的注入（§10.2 Skills）。
 *
 * 双通道：
 *   1) 文件系统安装到 $DSH_HOME/skills/<name>/SKILL.md（DSH skill-filesystem 默认发现根，rank 400）
 *      —— 只新增，不覆盖任何已有文件（P8）；
 *   2) 若 ctx.skills.register 可用，在内存注册（用于非文件系统发现场景 / installSkillsToHome=false）。
 *
 * 规则与评分锚点全部外置为 SKILL.md，改文档即生效。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveDshHome } from './config.js'

const HERE = dirname(fileURLToPath(import.meta.url))
export const SKILLS_DIR = join(HERE, '..', 'skills')

export const SKILL_NAMES = Object.freeze([
  'project-review',
  'design-brief',
  'style-dna-schema',
  'sketch-prompt',
  'dfm-checklist',
  'aesthetics-rubric',
  'review-report',
  'revision-order',
  'proposal-template',
  'handoff-checklist',
  'gate-questions',
])

export function parseFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text)
  if (!match) return null
  const fields = {}
  for (const line of match[1].split('\n')) {
    const field = /^([a-zA-Z0-9_-]+):\s*(.*)$/.exec(line.replace(/\r+$/, ''))
    if (!field) continue
    fields[field[1]] = field[2].trim().replace(/^["']|["']$/g, '')
  }
  if (!fields.name || !fields.description) return null
  return { ...fields, body: match[2] }
}

export function loadSkill(name, baseDir = SKILLS_DIR) {
  const path = join(baseDir, name, 'SKILL.md')
  if (!existsSync(path)) return null
  const parsed = parseFrontmatter(readFileSync(path, 'utf8'))
  if (!parsed) return null
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(parsed.name)) return null
  return { ...parsed, name, path }
}

export function installSkills(ctx, config = {}) {
  const disposers = []
  const installed = []
  const registered = []
  const dshHome = resolveDshHome()
  const targetRoot = join(dshHome, 'skills')
  let skillsApi = ctx.skills
  if (typeof ctx.get === 'function') {
    try { skillsApi = ctx.get('skills') ?? skillsApi } catch { /* 精简 profile 无 skills 服务，走文件安装通道 */ }
  }

  for (const name of SKILL_NAMES) {
    const skill = loadSkill(name)
    if (!skill) continue

    let fileInstalled = false
    if (config.installSkillsToHome !== false) {
      const target = join(targetRoot, name, 'SKILL.md')
      if (!existsSync(target)) {
        mkdirSync(dirname(target), { recursive: true })
        writeFileSync(target, readFileSync(skill.path, 'utf8'), 'utf8')
        fileInstalled = true
      }
      installed.push({ name, target, created: fileInstalled })
    }

    // 文件系统已安装时无需重复内存注册（避免与 skill-filesystem provider 重名告警）
    if (!fileInstalled && skillsApi && typeof skillsApi.register === 'function') {
      try {
        const dispose = skillsApi.register({
          name: skill.name,
          description: skill.description,
          whenToUse: skill.whenToUse || '',
          source: 'runtime',
          content: skill.body,
        })
        if (typeof dispose === 'function') disposers.push(dispose)
        registered.push(name)
      } catch {
        // 运行时同名技能已存在：视为已安装，不阻断插件加载
      }
    }
  }

  return { names: SKILL_NAMES, installed, registered, disposers }
}
