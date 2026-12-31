import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createSettingsStore, normalizePreferences, normalizeModel, normalizeLibraryDir, listImageModels, enabledModelsSorted,
  pickImageModel, sizeFor, DEFAULT_PREFERENCES,
} from '../src/settings.js'
import { DEFAULTS } from '../src/config.js'

function store() {
  const dir = mkdtempSync(join(tmpdir(), 'pd-set-'))
  return { dir, s: createSettingsStore({ dataDir: dir }) }
}

test('默认喜好与模型列表持久化，重新加载一致', () => {
  const { dir, s } = store()
  assert.deepEqual(s.load().preferences, DEFAULT_PREFERENCES)
  const saved = s.save({
    preferences: { aspect: '16:9', resolution: '2K', count: 2, negativePrompt: '水印', defaultModelId: 'm1' },
    imageModels: [
      { id: 'm1', label: '主力模型', type: 'openai', endpoint: 'https://api.example.com/v1/images/generations', apiKeyEnv: 'IMG_KEY', model: 'gpt-image-1', priority: 1, enabled: true },
      { id: 'm2', label: '备用', type: 'custom', endpoint: 'http://127.0.0.1:9000/gen', apiKeyEnv: '', model: 'local', priority: 2, enabled: true },
    ],
  })
  assert.equal(saved.preferences.aspect, '16:9')
  assert.equal(saved.imageModels.length, 2)
  assert.ok(existsSync(join(dir, 'settings.json')))
  const again = s.load()
  assert.equal(again.preferences.count, 2)
  assert.equal(again.imageModels[1].id, 'm2')
  assert.equal(again.imageModels[0].priority, 1)
})

test('母文件夹手动设置持久化，无默认路径', () => {
  const { dir, s } = store()
  assert.equal(s.load().libraryDir, '')
  const saved = s.save({ libraryDir: join(dir, '输出'), preferences: {}, imageModels: [] })
  assert.equal(saved.libraryDir, join(dir, '输出'))
  const again = s.load()
  assert.equal(again.libraryDir, join(dir, '输出'))
  assert.equal(again.version, 1)
  // 清空即回到未设置
  assert.equal(s.save({ libraryDir: '', preferences: {}, imageModels: [] }).libraryDir, '')
  assert.equal(normalizeLibraryDir('   '), '')
  assert.throws(() => normalizeLibraryDir('relative/path'), /绝对路径/)
  assert.throws(() => normalizeLibraryDir(123), /字符串/)
  assert.throws(() => s.save({ libraryDir: 'relative', preferences: {}, imageModels: [] }), /绝对路径/)
})

test('非法设置响亮报错', () => {
  assert.throws(() => normalizePreferences({ count: 0 }), /count/)
  assert.throws(() => normalizePreferences({ count: 9 }), /count/)
  assert.throws(() => normalizeModel({ type: 'bad' }), /type/)
  assert.throws(() => normalizeModel({ label: 'x', type: 'openai', endpoint: 'ftp://x', apiKeyEnv: 'K' }), /endpoint/)
  assert.throws(() => normalizeModel({ label: 'x', type: 'openai', endpoint: 'https://x', apiKeyEnv: '' }), /apiKeyEnv/)
  const { s } = store()
  assert.throws(() => s.save({ preferences: { count: 5 }, imageModels: [] }), /count/)
})

test('模型优先级与默认模型解析', () => {
  const config = { providers: JSON.parse(JSON.stringify(DEFAULTS.providers)) }
  const settings = {
    preferences: { defaultModelId: 'm2' },
    imageModels: [
      { id: 'm1', label: 'A', type: 'openai', endpoint: 'https://a', apiKeyEnv: 'A', model: 'a', timeoutMs: 1000, priority: 2, enabled: true },
      { id: 'm2', label: 'B', type: 'custom', endpoint: 'https://b', apiKeyEnv: '', model: 'b', timeoutMs: 1000, priority: 5, enabled: true },
      { id: 'm3', label: 'C', type: 'openai', endpoint: 'https://c', apiKeyEnv: 'C', model: 'c', timeoutMs: 1000, priority: 1, enabled: false },
    ],
  }
  const sorted = enabledModelsSorted(config, settings)
  assert.deepEqual(sorted.map((m) => m.id), ['m1', 'm2'])
  assert.equal(pickImageModel(config, settings, '').id, 'm2')       // 默认喜好优先
  assert.equal(pickImageModel(config, settings, 'm1').id, 'm1')    // 显式指定
  assert.equal(pickImageModel(config, settings, 'm3'), null)       // 停用模型不可用
  assert.equal(pickImageModel(config, { ...settings, preferences: {} }, '').id, 'm1') // 按优先级
  // 配置文件兜底
  const cfg2 = { providers: JSON.parse(JSON.stringify(DEFAULTS.providers)) }
  cfg2.providers.imageGenerate = { type: 'openai', endpoint: 'https://cfg', apiKeyEnv: 'K', model: 'cfg-model', timeoutMs: 1000 }
  const all = listImageModels(cfg2, { imageModels: [] })
  assert.equal(all.length, 1)
  assert.equal(all[0].id, '__config__')
  assert.equal(pickImageModel(cfg2, { preferences: {}, imageModels: [] }).model, 'cfg-model')
  // 都没有
  assert.equal(pickImageModel(config, { preferences: {}, imageModels: [] }), null)
})

test('比例与分辨率映射尺寸', () => {
  assert.equal(sizeFor('1:1', '1K'), '1024x1024')
  assert.equal(sizeFor('16:9', '1K'), '1536x864')
  assert.equal(sizeFor('9:16', '2K'), '1728x3072')
  assert.equal(sizeFor('未知', '9K', 'fallback'), 'fallback')
})

test('保存空生图来源列表时自动补内置来源，返回结果与 load 一致；超时上限受保护', () => {
  const { s } = store()
  const saved = s.save({ libraryDir: '', preferences: {}, imageModels: [], imageSources: [] })
  assert.equal(saved.imageSources.length, 1)
  assert.equal(saved.imageSources[0].type, 'builtin')
  assert.equal(s.load().imageSources.length, 1)
  assert.throws(() => s.save({
    libraryDir: '', preferences: {}, imageModels: [],
    imageSources: [{ type: 'builtin', timeoutMs: 99999999 }],
  }), /3600000/)
  assert.throws(() => s.save({
    libraryDir: '', preferences: {}, imageModels: [{ type: 'openai', endpoint: 'https://x', apiKeyEnv: 'K', timeoutMs: 99999999 }],
  }), /3600000/)
})
