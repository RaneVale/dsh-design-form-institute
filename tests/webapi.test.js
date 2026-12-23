import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { normalizeConfig, DEFAULTS } from '../src/config.js'
import { createLibrary } from '../src/library.js'
import { createSettingsStore, pickImageModel } from '../src/settings.js'
import { createProviders } from '../src/providers.js'
import { createApi, registerWebApi, API_PREFIX } from '../src/webapi.js'
import { createStore } from '../src/state.js'
import { apply } from '../index.js'

const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

async function withStubServer(fn) {
  const requests = []
  const server = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      try { requests.push(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')) } catch { requests.push({}) }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ data: [{ b64_json: PNG_B64 }] }))
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  try {
    return await fn({ endpoint: `http://127.0.0.1:${port}/v1/images/generations`, requests })
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

function makeApi(libraryDir, env = { STUB_IMG_KEY: 'test-key' }) {
  const config = normalizeConfig({ libraryDir })
  const library = createLibrary({ libraryDir })
  const settingsStore = createSettingsStore({ libraryDir: library.root })
  const store = createStore({ root: library.projectsRoot, config, projectDirResolver: (name) => library.ensureProjectFolder(name) })
  const providers = createProviders(config, env, {
    resolveImage: ({ modelId } = {}) => pickImageModel(config, settingsStore.load(), modelId ?? ''),
  })
  const api = createApi({ config, store, library, settingsStore, providers, version: '4.0.0' })
  return { config, library, settingsStore, store, providers, api }
}

test('工作台 API：未配置模型时诚实报错，配置后按设置生成并入库', async () => {
  await withStubServer(async ({ endpoint, requests }) => {
    const libraryDir = join(mkdtempSync(join(tmpdir(), 'pd-api-')), '母文件夹')
    const { api, library, settingsStore } = makeApi(libraryDir)

    const unconfigured = await api.generate({ body: { prompt: '极简台灯' } })
    assert.equal(unconfigured.status, 400)
    assert.equal(unconfigured.json.error, 'PROVIDER_NOT_CONFIGURED')

    const empty = await api.generate({ body: { prompt: '   ' } })
    assert.equal(empty.json.error, 'EMPTY_PROMPT')

    const bad = await api.saveSettings({ body: { preferences: { count: 9 }, imageModels: [] } })
    assert.equal(bad.status, 400)
    assert.equal(bad.json.error, 'INVALID_SETTINGS')

    const saved = await api.saveSettings({
      body: {
        preferences: { aspect: '4:3', resolution: '1K', count: 1, negativePrompt: '水印', defaultModelId: 'm1' },
        imageModels: [{ id: 'm1', label: '主力', type: 'openai', endpoint, apiKeyEnv: 'STUB_IMG_KEY', model: 'gpt-image-1', priority: 1, enabled: true }],
      },
    })
    assert.equal(saved.status, 200)
    assert.equal(saved.json.settings.preferences.aspect, '4:3')

    const st = await api.status()
    assert.equal(st.json.configured, true)
    assert.equal(st.json.models[0].id, 'm1')
    assert.equal(st.json.libraryDir, library.root)

    const gen = await api.generate({ body: { prompt: '极简台灯，隐藏光源', title: '台灯探索' } })
    assert.equal(gen.status, 200)
    assert.equal(gen.json.ok, true)
    assert.equal(gen.json.assets.length, 1)
    const asset = gen.json.assets[0]
    assert.equal(asset.source, 'workbench')
    assert.equal(asset.prompt, '极简台灯，隐藏光源')
    assert.equal(asset.negativePrompt, '水印')
    assert.equal(asset.aspect, '4:3')
    assert.equal(asset.model, 'gpt-image-1')
    assert.match(asset.group, /^\d{8}-\d{4}_台灯探索$/)
    assert.ok(existsSync(join(library.root, asset.file)))
    assert.ok(asset.file.startsWith('library/workbench/'))
    // 原始文件同时存在于 workbench 批次目录
    const workbenchFile = join(library.workbenchRoot, asset.group, asset.name)
    assert.ok(existsSync(workbenchFile))
    // 请求体带比例换算后的尺寸与负向词
    assert.equal(requests.at(-1).size, '1152x864')
    assert.match(requests.at(-1).prompt, /避免出现：水印/)

    const projInit = await api.generate({ body: { prompt: '归入项目', project: 'Aurora' } })
    assert.equal(projInit.status, 200)
    assert.equal(projInit.json.assets[0].source, 'project')
    assert.match(projInit.json.projectFolder, /^\d{8}-\d{4}_Aurora$/)
    assert.ok(projInit.json.assets[0].file.startsWith('library/project/'))

    const listed = await api.assets({ query: { source: 'workbench' } })
    assert.equal(listed.json.assets.length, 1)
    const all = await api.assets({ query: {} })
    assert.equal(all.json.assets.length, 2)
    const projects = await api.projects()
    assert.equal(projects.json.projects.length, 1)
    assert.equal(projects.json.projects[0].name, 'Aurora')

    const index = JSON.parse(readFileSync(library.indexFile, 'utf8'))
    assert.equal(index.assets.length, 2)
    void settingsStore
  })
})

test('工作台 API：POST 拒绝跨站来源并注册全部路由', async () => {
  const libraryDir = join(mkdtempSync(join(tmpdir(), 'pd-api2-')), '母文件夹')
  const { config, library, store, settingsStore, providers } = makeApi(libraryDir)
  const routes = []
  const fakeCtx = { webServer: { register: (route) => { routes.push(route); return () => {} } } }
  const disposers = registerWebApi(fakeCtx, { config, store, library, settingsStore, providers, version: '4.0.0' })
  assert.equal(routes.length, 7)
  assert.equal(disposers.length, 7)
  assert.deepEqual([...new Set(routes.map((r) => r.path))].sort(), [
    `${API_PREFIX}/assets`, `${API_PREFIX}/file`, `${API_PREFIX}/generate`,
    `${API_PREFIX}/projects`, `${API_PREFIX}/settings`, `${API_PREFIX}/status`,
  ].sort())
  assert.equal(routes.filter((r) => r.path === `${API_PREFIX}/settings`).length, 2, 'GET/POST 两个 settings 路由')
  // 跨站来源的 POST 被拒绝
  const generateRoute = routes.find((r) => r.path === `${API_PREFIX}/generate`)
  let statusCode = 0
  let body = ''
  const res = {
    writeHead: (code) => { statusCode = code; return res },
    end: (chunk) => { body = String(chunk ?? ''); return res },
    writableEnded: false,
  }
  await generateRoute.handler({ method: 'POST', url: `${API_PREFIX}/generate`, headers: { origin: 'http://evil.example', host: '127.0.0.1:1234' }, [Symbol.asyncIterator]: async function* () {} }, res)
  assert.equal(statusCode, 403)
  assert.match(body, /UNTRUSTED_ORIGIN/)
})

test('对话中的 pd_image_generate 落在项目子文件夹并自动备份到素材库', async () => {
  await withStubServer(async ({ endpoint }) => {
    const libraryDir = join(mkdtempSync(join(tmpdir(), 'pd-chat-')), '母文件夹')
    const dshHome = mkdtempSync(join(tmpdir(), 'pd-home-'))
    const prevHome = process.env.DSH_HOME
    const prevKey = process.env.STUB_IMG_KEY
    process.env.DSH_HOME = dshHome
    process.env.STUB_IMG_KEY = 'k'
    try {
      const tools = new Map()
      const routes = []
      const ctx = {
        tools: { register: (spec) => { tools.set(spec.name, spec); return () => tools.delete(spec.name) } },
        systemPrompt: { section: () => () => {} },
        get: () => undefined,
        effect: () => () => {},
        inject: (deps, cb) => { cb({ webServer: { register: (r) => { routes.push(r); return () => {} } } }) },
      }
      apply(ctx, {
        libraryDir,
        installSkillsToHome: false,
        providers: { imageGenerate: { type: 'openai', endpoint, apiKeyEnv: 'STUB_IMG_KEY', model: 'gpt-image-1', timeoutMs: 5000 } },
      })
      assert.equal(routes.length, 7)
      const result = await tools.get('pd_image_generate').execute({
        project: 'Aurora', prompt: '极简台灯', outputPath: '05_效果图/hero.png', aspect: '16:9', resolution: '1K',
      })
      assert.equal(result.ok, true)
      assert.match(basename(result.projectDir), /^\d{8}-\d{4}_Aurora$/)
      assert.ok(existsSync(join(result.projectDir, '05_效果图', 'hero.png')))
      assert.equal(result.images[0].saved, true)
      assert.equal(result.backups.length, 1)
      const backup = result.backups[0]
      assert.equal(backup.source, 'chat')
      assert.equal(backup.project, 'Aurora')
      assert.ok(backup.file.startsWith('library/chat/'))
      assert.ok(existsSync(join(libraryDir, backup.file)))
      // 越界 outputPath 被拒绝
      const bad = await tools.get('pd_image_generate').execute({ project: 'Aurora', prompt: 'x', outputPath: '../../escape.png' })
      assert.equal(bad.ok, false)
      assert.equal(bad.error, 'INVALID_OUTPUT_PATH')
    } finally {
      if (prevHome === undefined) delete process.env.DSH_HOME
      else process.env.DSH_HOME = prevHome
      if (prevKey === undefined) delete process.env.STUB_IMG_KEY
      else process.env.STUB_IMG_KEY = prevKey
      void DEFAULTS
    }
  })
})
