import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createLibrary, defaultLibraryDir, resolveLibraryDir, resolveProjectsRoot, formatStamp } from '../src/library.js'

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

test('母文件夹默认位于 $DSH_HOME/design-form-institute', () => {
  const env = { DSH_HOME: join(tmpdir(), 'dsh-home-x') }
  assert.equal(defaultLibraryDir(env), join(env.DSH_HOME, 'design-form-institute'))
  assert.equal(resolveLibraryDir({}, env), join(env.DSH_HOME, 'design-form-institute'))
  assert.equal(resolveLibraryDir({ libraryDir: join(tmpdir(), 'custom-lib') }, env), join(tmpdir(), 'custom-lib'))
  assert.equal(resolveProjectsRoot({}, env), join(env.DSH_HOME, 'design-form-institute', 'projects'))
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
