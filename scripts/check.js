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
check(pkg.engines?.dsh === '>=0.3.0-rc.1', 'engines.dsh 必须为 ">=0.3.0-rc.1"（兼容 0.3.0 及以上全部版本，无上限，含 0.3.0-rc.1 预发布）')
check(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(pkg.version ?? ''), 'package.json.version 必须是合法 SemVer')
check(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pkg.name ?? ''), 'package.json.name 必须为全小写 kebab-case（npm 包名不允许大写与空格）')
check(pkg.name === 'dsh-design-form-institute', 'package.json.name 必须为 dsh-design-form-institute')
check(pkg.version === PLUGIN_VERSION, `PLUGIN_VERSION (${PLUGIN_VERSION}) 与 package.json.version (${pkg.version}) 不一致`)
check(pkg.version.startsWith('2.'), '插件第一位版本号固定为 2，除非用户明确要求调整')
for (const dep of Object.keys(pkg.peerDependencies ?? {})) {
  check(!/^@deepseek-ai\/dsh(-|$)/.test(dep), `不应声明 ${dep} peer 范围，engines.dsh 已表达 DSH 版本要求`)
}
for (const entry of pkg.files ?? []) {
  if (entry.includes('*')) {
    const [dir, glob] = entry.split('/')
    const matched = existsSync(join(ROOT, dir))
      ? readdirSync(join(ROOT, dir)).filter((name) => new RegExp(`^${glob.replace(/\./g, '\\.').replace(/\*/g, '.*')}$`).test(name))
      : []
    check(matched.length > 0, `package.json files 中通配符未匹配到文件: ${entry}`)
  } else {
    check(existsSync(join(ROOT, entry)), `package.json files 中缺少路径: ${entry}`)
  }
}
// DSH 0.3.0 展示元数据：locale/en.json 为锚点，locale/zh.json 提供显示名称，icon 提供图标
const zhLocale = JSON.parse(readFileSync(join(ROOT, 'locale', 'zh.json'), 'utf8'))
const enLocale = JSON.parse(readFileSync(join(ROOT, 'locale', 'en.json'), 'utf8'))
check(zhLocale.meta?.title === '造形研究院', 'locale/zh.json 的 meta.title 必须为「造形研究院」（中文界面显示名）')
check(enLocale.meta?.title === 'dsh-Design Form Institute', 'locale/en.json 的 meta.title 必须为「dsh-Design Form Institute」（英文界面显示名）')
check(typeof zhLocale.meta?.description === 'string' && zhLocale.meta.description.length > 0, 'locale/zh.json 缺少 meta.description')
check(typeof enLocale.meta?.title === 'string' && enLocale.meta.title.length > 0, 'locale/en.json 缺少 meta.title（DSH 0.3.0 读取本地化资源的锚点）')
check(typeof enLocale.meta?.description === 'string' && enLocale.meta.description.length > 0, 'locale/en.json 缺少 meta.description')
check(pkg.exports?.['./locale/*.json'] === './locale/*.json', 'exports 必须导出 ./locale/*.json')
check(pkg.icon === 'icon.svg' && pkg.exports?.['./icon'] === './icon.svg', 'package.json 缺少 icon 或 ./icon 导出')
check(statSync(join(ROOT, 'icon.svg')).size <= 256 * 1024, 'icon.svg 超过 256 KiB 限制')
check((pkg.files ?? []).includes('locale/*.json') && (pkg.files ?? []).includes('icon.svg'), 'files 必须包含 locale/*.json 与 icon.svg')
// 客户端工作台入口：dsh.client + ./client 导出（左侧固定入口 / 主面板 / 设置分区）
check(pkg.exports?.['./client'] === './client/client.js', 'exports 必须导出 ./client -> ./client/client.js')
check(existsSync(join(ROOT, 'client', 'client.js')), '缺少 client/client.js 客户端入口')
check(pkg.dsh?.client?.platform === 'web', 'package.json 缺少 dsh.client.platform = "web"')
check(Array.isArray(pkg.dsh?.client?.inject), 'package.json 缺少 dsh.client.inject 数组')
check((pkg.files ?? []).includes('client'), 'files 必须包含 client 目录')
const clientJs = readFileSync(join(ROOT, 'client', 'client.js'), 'utf8')
check(clientJs.includes('__ModuleLoader__.load('), 'client/client.js 必须以 window.__ModuleLoader__.load 格式加载')
for (const slot of ['sidebar.panellist', 'main', 'settings.section']) {
  check(clientJs.includes("'" + slot + "'"), 'client/client.js 缺少槽位注册: ' + slot)
}
check(clientJs.includes('/dsh-design-form-institute/api'), 'client/client.js 必须调用同源工作台 API 前缀')
check(!/require\(['"](?!react['"])/.test(clientJs), 'client/client.js 只允许 require("react")，不得依赖第三方包')
const FLOOR = '0.3.0-rc.1'
const COMPAT_MATRIX = {
  '0.2.2': false, '0.3.0-alpha.1': false, '0.3.0-rc.0': false, '0.3.0-rc.1': true,
  '0.3.0-rc.3': true, '0.3.0': true, '0.3.9': true,
  '0.4.0-rc.1': true, '0.4.0-rc.2': true, '0.4.0': true, '0.4.1-alpha.1': true, '1.0.0': true,
}
for (const [v, expected] of Object.entries(COMPAT_MATRIX)) {
  check(satisfiesMin(v, pkg.engines?.dsh) === expected, `DSH 兼容性矩阵不符: ${v}`)
  check((compareSemver(v, FLOOR) >= 0) === expected, `DSH 基线比较不符: ${v}`)
}
const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8')
check(changelog.includes(`## ${pkg.version}\n`), `CHANGELOG.md 缺少当前版本条目: ## ${pkg.version}`)
check(['小改动', '大改动', '第一位固定不动'].every((k) => changelog.includes(k)), 'CHANGELOG.md 缺少版本递增规则说明（小改动/大改动/第一位固定不动）')
const versionHeadings = [...changelog.matchAll(/^## (\d+\.\d+\.\d+)\s*$/gm)].map((m) => m[1])
check(new Set(versionHeadings).size === versionHeadings.length, 'CHANGELOG.md 存在重复的版本条目')
info.push(`manifest: ${pkg.name}@${pkg.version}, displayName(zh)=${zhLocale.meta?.title}, dshCompatibility=${pkg.engines?.dsh}, files=${pkg.files.length}, changelogVersions=${versionHeadings.length}`)

// 2. JS 语法
const jsFiles = [join(ROOT, 'index.js'), join(ROOT, 'client', 'client.js'), ...walk(join(ROOT, 'src'), (p) => p.endsWith('.js')),
  ...walk(join(ROOT, 'workflows'), (p) => p.endsWith('.js')),
  ...walk(join(ROOT, 'tests'), (p) => p.endsWith('.js')),
  ...walk(join(ROOT, 'scripts'), (p) => p.endsWith('.js'))]
for (const file of jsFiles) {
  try { execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' }) }
  catch (err) { errors.push(`JS 语法错误 ${file}: ${String(err.stderr || err.message).slice(0, 300)}`) }
}
info.push(`JS 语法检查: ${jsFiles.length} 个文件`)

// 3. cordis.patch.yml（结构校验：bundle 行 + 造形研究院 preset 行）
const patch = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8')
check(/^- insert:/m.test(patch), 'cordis.patch.yml 缺少 insert 段')
const insertRows = [...patch.matchAll(/^\s{4}-\s+id:\s*([a-z0-9-]+)/gm)].map((m) => m[1])
check(insertRows.length === 2, `cordis.patch.yml 应插入 2 行（bundle + preset），实际 ${insertRows.length}`)
check(insertRows[0] === 'dsh-design-form-institute', '第一行 insert 应为 dsh-design-form-institute')
check(insertRows[1] === 'preset-design-form-institute', '第二行 insert 应为 preset-design-form-institute')
check(/name:\s*dsh-design-form-institute/.test(patch), 'cordis.patch.yml 的 bundle name 应与包名一致')
const presetBlock = patch.slice(patch.indexOf('id: preset-design-form-institute'))
check(/name:\s*'@deepseek-ai\/dsh-agent-preset'/.test(presetBlock), 'preset 行必须挂载 @deepseek-ai/dsh-agent-preset')
check(/id:\s*design-form-institute/.test(presetBlock), 'preset config.id 必须为 design-form-institute')
check(/^\s{8}name:\s*造形研究院\s*$/m.test(presetBlock), 'preset 展示名称必须为「造形研究院」')
check(/description:\s*.+/.test(presetBlock), 'preset 缺少 description')
check(/order:\s*\d+/.test(presetBlock), 'preset 缺少 order')
for (const required of [
  '@deepseek-ai/dsh-persona',
  '@deepseek-ai/dsh-skill-filesystem',
  '@deepseek-ai/dsh-tool-skill',
  '@deepseek-ai/dsh-tool-ask-user',
  '@deepseek-ai/dsh-tool-subagent',
  '@deepseek-ai/dsh-tool-subagent-control',
  'id: tool-subagent-fork',
  'dsh-design-form-institute/package.json',
]) {
  check(presetBlock.includes(required), `造形研究院 preset 缺少必需组合项: ${required}`)
}
for (const obsolete of [
  '@deepseek-ai/dsh-workflow-ptc',
  '@deepseek-ai/dsh-tool-workflow',
  '@deepseek-ai/dsh-client-ui-workflow-run',
  '@deepseek-ai/dsh-tool-ralph',
  '@deepseek-ai/dsh-agent-tool-presentation',
  'workflowEngine:',
]) {
  check(!patch.includes(obsolete), `cordis.patch.yml 不得引用 DSH 0.4 已移除项: ${obsolete}`)
  check(!readFileSync(join(ROOT, 'presets', 'product-design.cordis.yml'), 'utf8').includes(obsolete),
    `presets/product-design.cordis.yml 不得引用 DSH 0.4 已移除项: ${obsolete}`)
}
const personaSection = presetBlock.slice(presetBlock.indexOf('id: persona'), presetBlock.indexOf('id: agent-instructions'))
for (const keyword of ['S0', 'S9', 'pd_*', '门 A', '门 B', '门 C', 'provider']) {
  check(personaSection.includes(keyword), `专家模式 persona 缺少流程约束关键字: ${keyword}`)
}
check(!/!!js/.test(personaSection), '专家模式 persona 文本不得包含 !!js 表达式')
const promptText = readFileSync(join(ROOT, 'src', 'prompt.js'), 'utf8')
check(promptText.includes('模式契约') && promptText.includes('design-form-institute'), 'src/prompt.js 缺少模式契约与专家模式 id 说明')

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
