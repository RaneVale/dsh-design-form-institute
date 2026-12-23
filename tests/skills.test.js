import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { installSkills, loadSkill, parseFrontmatter, SKILL_NAMES } from '../src/skills.js'
import { normalizeConfig } from '../src/config.js'

test('11 个 SKILL.md 均可加载且 frontmatter 合规', () => {
  for (const name of SKILL_NAMES) {
    const skill = loadSkill(name)
    assert.ok(skill, `技能加载失败: ${name}`)
    assert.equal(skill.name, name)
    assert.ok(skill.description.length > 0)
    assert.ok(skill.body.length > 100)
  }
})

test('frontmatter 解析容错', () => {
  assert.equal(parseFrontmatter('no frontmatter'), null)
  const parsed = parseFrontmatter('---\r\nname: demo-skill\r\ndescription: 描述\r\nwhenToUse: 时机\r\n---\r\n正文')
  assert.equal(parsed.name, 'demo-skill')
  assert.equal(parsed.description, '描述')
  assert.equal(parsed.body, '正文')
})

test('技能安装只新增不覆盖，且支持内存注册降级', () => {
  const dshHome = mkdtempSync(join(tmpdir(), 'pd-dshhome-'))
  const prev = process.env.DSH_HOME
  process.env.DSH_HOME = dshHome
  try {
    const cfg = normalizeConfig({ installSkillsToHome: true })
    const ctx = { get: () => undefined }
    const result = installSkills(ctx, cfg)
    assert.equal(result.names.length, 11)
    assert.ok(result.installed.every((i) => i.created))
    const target = join(dshHome, 'skills', 'project-review', 'SKILL.md')
    assert.ok(existsSync(target))
    const original = readFileSync(target, 'utf8')
    // 二次安装不覆盖
    const second = installSkills(ctx, cfg)
    assert.ok(second.installed.every((i) => i.created === false))
    assert.equal(readFileSync(target, 'utf8'), original)
  } finally {
    if (prev === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prev
  }
})
