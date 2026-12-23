/**
 * 发布前自检：语法、manifest、patch、SKILL.md、JSON Schema、工作流脚本、files 清单。
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseFrontmatter, SKILL_NAMES } from '../src/skills.js'
import { PLUGIN_VERSION } from '../src/config.js'
import { compareSemver, satisfiesMin } from '../src/semver.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const errors = []
const info = []

function check(cond, message) {
  if (!cond) errors.push(message)
}

function walk(dir, filter) {
  const out = []
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    if (statSync(p).isDirectory()) out.push(...walk(p, filter))
    else if (filter(p)) out.push(p)
  }
  return out
}

// 1. package.json
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
check(pkg.dsh?.bundle?.patch === './cordis.patch.yml', 'package.json 缺少 dsh.bundle.patch')
check(pkg.type === 'module', 'package.json 必须为 type: module')
check(existsSync(join(ROOT, pkg.main)), `main 不存在: ${pkg.main}`)
check(!pkg.scripts?.prepare && !pkg.scripts?.build, 'GitHub 安装必须无 build/prepare 脚本')
check(!pkg.dependencies || Object.keys(pkg.dependencies).length === 0, '不应有第三方运行时依赖')
check(pkg.engines?.dsh === '>=0.2.2-rc.1', 'engines.dsh 必须为 ">=0.2.2-rc.1"（兼容 0.2.2 及以上全部版本，无上限，含 0.2.2-rc.1 预发布）')
check(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(pkg.version ?? ''), 'package.json.version 必须是合法 SemVer')
check(pkg.version === PLUGIN_VERSION, `PLUGIN_VERSION (${PLUGIN_VERSION}) 与 package.json.version (${pkg.version}) 不一致`)
for (const dep of Object.keys(pkg.peerDependencies ?? {})) {
  check(!/^@deepseek-ai\/dsh(-|$)/.test(dep), `不应声明 ${dep} peer 范围，engines.dsh 已表达 DSH 版本要求`)
}
for (const entry of pkg.files ?? []) {
  check(existsSync(join(ROOT, entry)), `package.json files 中缺少路径: ${entry}`)
}
const FLOOR = '0.2.2-rc.1'
const COMPAT_MATRIX = {
  '0.2.1': false, '0.2.2-rc.0': false, '0.2.2-rc.1': true,
  '0.2.2': true, '0.2.9': true, '0.3.0': true, '1.0.0': true,
}
for (const [v, expected] of Object.entries(COMPAT_MATRIX)) {
  check(satisfiesMin(v, pkg.engines?.dsh) === expected, `DSH 兼容性矩阵不符: ${v}`)
  check((compareSemver(v, FLOOR) >= 0) === expected, `DSH 基线比较不符: ${v}`)
}
const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8')
check(changelog.includes(`## ${pkg.version}\n`), `CHANGELOG.md 缺少当前版本条目: ## ${pkg.version}`)
check(['小变动', '中变动', '大变动'].every((k) => changelog.includes(k)), 'CHANGELOG.md 缺少版本递增规则说明（小变动/中变动/大变动）')
const versionHeadings = [...changelog.matchAll(/^## (\d+\.\d+\.\d+)\s*$/gm)].map((m) => m[1])
check(new Set(versionHeadings).size === versionHeadings.length, 'CHANGELOG.md 存在重复的版本条目')
info.push(`manifest: ${pkg.name}@${pkg.version}, dshCompatibility=${pkg.engines?.dsh}, files=${pkg.files.length}, changelogVersions=${versionHeadings.length}`)

// 2. JS 语法
const jsFiles = [join(ROOT, 'index.js'), ...walk(join(ROOT, 'src'), (p) => p.endsWith('.js')),
  ...walk(join(ROOT, 'workflows'), (p) => p.endsWith('.js')),
  ...walk(join(ROOT, 'tests'), (p) => p.endsWith('.js')),
  ...walk(join(ROOT, 'scripts'), (p) => p.endsWith('.js'))]
for (const file of jsFiles) {
  try { execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' }) }
  catch (err) { errors.push(`JS 语法错误 ${file}: ${String(err.stderr || err.message).slice(0, 300)}`) }
}
info.push(`JS 语法检查: ${jsFiles.length} 个文件`)

// 3. cordis.patch.yml（结构校验）
const patch = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8')
check(/^- insert:/m.test(patch), 'cordis.patch.yml 缺少 insert 段')
check(/id:\s*dsh-product-design-workflow/.test(patch), 'cordis.patch.yml 缺少唯一 id')
check(/name:\s*dsh-product-design-workflow/.test(patch), 'cordis.patch.yml 的 name 应与包名一致')
const insertRows = [...patch.matchAll(/^\s{4}-\s+id:\s*([a-z0-9-]+)/gm)].map((m) => m[1])
check(insertRows.length === 1, `cordis.patch.yml 应只插入 1 行，实际 ${insertRows.length}`)

// 4. SKILL.md frontmatter
for (const name of SKILL_NAMES) {
  const path = join(ROOT, 'skills', name, 'SKILL.md')
  check(existsSync(path), `缺少技能文件: ${path}`)
  if (!existsSync(path)) continue
  const parsed = parseFrontmatter(readFileSync(path, 'utf8'))
  check(Boolean(parsed), `技能 frontmatter 非法: ${name}`)
  check(parsed?.name === name, `技能 name 与目录不一致: ${name}`)
  check(Boolean(parsed?.description), `技能缺少 description: ${name}`)
  check((parsed?.description?.length ?? 0) <= 500, `技能 description 超过 500 字符: ${name}`)
}
info.push(`技能检查: ${SKILL_NAMES.length} 个`)

// 5. JSON Schema
const schemaFiles = walk(join(ROOT, 'schemas'), (p) => p.endsWith('.json'))
for (const file of schemaFiles) {
  try {
    const schema = JSON.parse(readFileSync(file, 'utf8'))
    check(schema.$schema && schema.type === 'object', `JSON Schema 无效: ${file}`)
  } catch (err) { errors.push(`JSON 解析失败 ${file}: ${err.message}`) }
}
info.push(`JSON Schema 检查: ${schemaFiles.length} 个`)

// 6. 工作流脚本可解析
const segFiles = ['segment-a-s1-s2.js', 'segment-b-s3-s4.js', 'segment-c-s5-s6.js', 'segment-d-s8-s9.js']
for (const file of segFiles) {
  const mod = await import(new URL(`../workflows/${file}`, import.meta.url))
  check(/^[a-z0-9-]+$/.test(mod.meta?.name), `工作流 meta.name 非法: ${file}`)
  check(typeof mod.meta?.description === 'string' && mod.meta.description.length > 0, `工作流缺少 description: ${file}`)
  try { new Function(mod.script) } catch (err) { errors.push(`工作流脚本解析失败 ${file}: ${err.message}`) }
  check(!/ask_user_question/.test(mod.script), `工作流不得发起人机交互: ${file}`)
}
info.push(`工作流脚本检查: ${segFiles.length} 段`)

console.log(info.join('\n'))
if (errors.length) {
  console.error('\n检查失败:\n' + errors.map((e) => ' - ' + e).join('\n'))
  process.exit(1)
}
console.log('全部检查通过。')
