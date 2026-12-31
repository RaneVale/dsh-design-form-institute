import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createLibrary, createLibraryService, resolvePluginDataDir, formatStamp } from '../src/library.js'
import { createSettingsStore } from '../src/settings.js'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

function tmpLibrary() {
  const root = mkdtempSync(join(tmpdir(), 'pd-lib-'))
  const library = createLibrary({ libraryDir: join(root, '母文件夹') })
  return { root, library }
}

function fakeImage(dir, name = 'hero.png') {
  const p = join(dir, name)
  writeFileSync(p, PNG)
  return p
}

test('插件数据目录固定在 $DSH_HOME/design-form-institute，母文件夹不再有默认路径', () => {
  const env = { DSH_HOME: join(tmpdir(), 'dsh-home-x') }
  assert.equal(resolvePluginDataDir(env), join(env.DSH_HOME, 'design-form-institute'))
})

test('母文件夹服务：未设置 → 手动设置生效 → 路径丢失提示重新指定', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'pd-data-'))
  const settingsStore = createSettingsStore({ dataDir })
  const service = createLibraryService({ settingsStore })

  const unset = service.resolve()
  assert.equal(unset.ok, false)
  assert.equal(unset.status, 'not-set')
  assert.equal(unset.libraryDir, '')
  assert.match(unset.message, /尚未设置母文件夹/)
  assert.deepEqual(service.stats(), { assets: 0, bySource: {}, projects: 0 })
  assert.deepEqual(service.listAssets(), [])
  assert.throws(() => service.ensureProjectFolder('Aurora'), /尚未设置母文件夹/)

  const dir = join(mkdtempSync(join(tmpdir(), 'pd-lib-parent-')), '我的母文件夹')
  mkdirSync(dir, { recursive: true })
  settingsStore.save({ libraryDir: dir, preferences: {}, imageModels: [] })
  const ready = service.resolve()
  assert.equal(ready.ok, true)
  assert.equal(ready.status, 'ready')
  assert.equal(ready.libraryDir, dir)
  assert.equal(service.root, dir)
  const projectDir = service.ensureProjectFolder('Aurora 台灯')
  assert.ok(existsSync(projectDir))
  assert.ok(projectDir.startsWith(dir))

  // 路径被删除 / 移动 → 找不到，须重新指定，不自动回退到任何默认位置
  rmSync(dir, { recursive: true, force: true })
  const missing = service.resolve()
  assert.equal(missing.ok, false)
  assert.equal(missing.status, 'missing')
  assert.equal(missing.libraryDir, dir)
  assert.match(missing.message, /找不到母文件夹/)
  assert.throws(() => service.ensureProjectFolder('Aurora 台灯'), /找不到母文件夹/)
})

test('项目子文件夹以「时间_项目名」命名且同名复用', () => {
  const { library } = tmpLibrary()
  const dir = library.ensureProjectFolder('Aurora 台灯')
  const folder = dir.split(/[\\/]/).pop()
  assert.match(folder, /^\d{8}-\d{4}_Aurora_台灯$/)
  assert.ok(existsSync(dir))
  assert.equal(library.ensureProjectFolder('Aurora 台灯'), dir)
  assert.equal(library.listProjects().length, 1)
  assert.equal(library.listProjects()[0].folder, folder)
})

test('工作台批次文件夹同名时自动加序号', () => {
  const { library } = tmpLibrary()
  const a = library.createWorkbenchBatch('台灯探索')
  const b = library.createWorkbenchBatch('台灯探索')
  assert.match(a.folder, /^\d{8}-\d{4}_台灯探索$/)
  assert.notEqual(a.folder, b.folder)
  assert.ok(existsSync(a.dir) && existsSync(a.backupDir))
})

test('素材库登记、备份与筛选', () => {
  const { root, library } = tmpLibrary()
  const src = fakeImage(mkdtempSync(join(tmpdir(), 'pd-src-')))
  const batch = library.createWorkbenchBatch('测试')
  const e = library.addAsset({ absFile: src, copyTo: batch.backupDir, source: 'workbench', group: batch.folder, prompt: '极简台灯', model: 'gpt-image-1', aspect: '1:1', resolution: '1K' })
  assert.equal(e.source, 'workbench')
  assert.equal(e.ext, '.png')
  assert.equal(e.width, 1)
  assert.equal(e.height, 1)
  assert.ok(e.file.startsWith('library/workbench/'))
  assert.ok(existsSync(join(root, '母文件夹', e.file)))
  assert.equal(library.listAssets({ source: 'workbench' }).length, 1)
  assert.equal(library.listAssets({ source: 'chat' }).length, 0)
  const index = JSON.parse(readFileSync(library.indexFile, 'utf8'))
  assert.equal(index.assets.length, 1)
  assert.equal(index.assets[0].prompt, '极简台灯')
})

test('素材文件解析只允许母文件夹内的图片', () => {
  const { library } = tmpLibrary()
  const src = fakeImage(mkdtempSync(join(tmpdir(), 'pd-src-')))
  const e = library.addAsset({ absFile: src, copyTo: join(library.assetsRoot, 'chat', 'x'), source: 'chat', group: 'x' })
  assert.ok(library.resolveSafeFile(e.file))
  assert.equal(library.resolveSafeFile('../outside.png'), null)
  assert.equal(library.resolveSafeFile('library/../secret.png'), null)
  assert.equal(library.resolveSafeFile('settings.json'), null)
  const txt = join(library.assetsRoot, 'note.txt')
  writeFileSync(txt, 'hi')
  assert.equal(library.resolveSafeFile('library/note.txt'), null)
  assert.ok(formatStamp(new Date(2026, 11, 23, 18, 5)) === '20261223-1805')
})

test('素材备份拒绝越界目录且不落盘，项目映射损坏时容错', () => {
  const { root, library } = tmpLibrary()
  const src = fakeImage(mkdtempSync(join(tmpdir(), 'pd-src-')))
  const outside = join(root, 'outside-backup')
  assert.throws(() => library.addAsset({ absFile: src, copyTo: outside, source: 'chat' }), /母文件夹内/)
  assert.ok(!existsSync(outside), '越界备份不得创建目录')
  assert.equal(library.stats().assets, 0)

  // 损坏的 projectsMap 不应导致 ensureProjectFolder 抛错
  writeFileSync(join(library.projectsRoot, '.projects.json'), '{"version":1,"projects":null}', 'utf8')
  const dir = library.ensureProjectFolder('NewProject')
  assert.ok(existsSync(dir))
})
