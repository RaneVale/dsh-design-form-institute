import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { normalizeConfig, DEFAULTS } from '../src/config.js'
import { createLibraryService } from '../src/library.js'
import { createSettingsStore, pickImageModel } from '../src/settings.js'
import { createProviders } from '../src/providers.js'
import { createImageRouter } from '../src/image-router.js'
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

function makeApi(libraryDir, env = { STUB_IMG_KEY: 'test-key' }, { seedDir = true, tools = [] } = {}) {
  const config = normalizeConfig({})
  const dataDir = mkdtempSync(join(tmpdir(), 'pd-data-'))
  const settingsStore = createSettingsStore({ dataDir })
  if (seedDir) {
    mkdirSync(libraryDir, { recursive: true })
    settingsStore.save({ libraryDir, preferences: {}, imageModels: [] })
  }
  const library = createLibraryService({ settingsStore })
  // 对话 / 工作流产物落在工作区（独立的临时工作区），与母文件夹（素材库）互不混淆
  const workspaceRoot = mkdtempSync(join(tmpdir(), 'pd-ws-'))
  const store = createStore({ root: workspaceRoot, config })
  const providers = createProviders(config, env, {
    resolveImage: ({ modelId } = {}) => pickImageModel(config, settingsStore.load(), modelId ?? ''),
  })
  const toolsService = {
    visible: () => tools,
    registered: (name) => tools.find((t) => t.name === name) ?? null,
    get: (name) => tools.find((t) => t.name === name) ?? null,
    register: () => () => {},
  }
  const imageRouter = createImageRouter({ ctx: { tools: toolsService }, config, settingsStore, providers })
  const api = createApi({ config, store, library, settingsStore, providers, imageRouter, version: '2.4.0' })
  return { config, library, settingsStore, store, providers, imageRouter, toolsService, api, dataDir, workspaceRoot }
}

/** 模拟真实 DSH webServer：同一 path 重复注册会抛错。 */
function fakeWebServer() {
  const routes = new Map()
  return {
    routes,
    register(route) {
      if (routes.has(route.path)) throw new Error(`duplicate ${route.kind} route "${route.path}"`)
      routes.set(route.path, route)
      return () => routes.delete(route.path)
    },
  }
}

function fakeRes() {
  const res = {
    status: 0,
    headers: {},
    body: '',
    writableEnded: false,
    writeHead(code, headers) { res.status = code; res.headers = headers || {}; return res },
    end(chunk) { res.body = String(chunk ?? ''); res.writableEnded = true; return res },
  }
  return res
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

test('工作台 API：每个 path 只注册一条路由（重复注册不抛错），按 method 分发且拒绝跨站 POST', async () => {
  const libraryDir = join(mkdtempSync(join(tmpdir(), 'pd-api2-')), '母文件夹')
  const { config, library, store, settingsStore, providers, imageRouter } = makeApi(libraryDir)
  const web = fakeWebServer()
  const saved = []
  const origRegister = web.register
  web.register = (route) => { const off = origRegister(route); saved.push(route); return off }
  const disposers = registerWebApi({ webServer: web }, { config, store, library, settingsStore, providers, imageRouter, version: '2.4.0' })
  // 关键回归：真实宿主同一 path 重复注册会抛错，之前 GET/POST 两条 /settings 导致后面的 /assets 等全部没挂上（404）
  assert.equal(web.routes.size, 7)
  assert.equal(disposers.length, 7)
  assert.deepEqual([...web.routes.keys()].sort(), [
    `${API_PREFIX}/assets`, `${API_PREFIX}/file`, `${API_PREFIX}/generate`,
    `${API_PREFIX}/projects`, `${API_PREFIX}/settings`, `${API_PREFIX}/sources`, `${API_PREFIX}/status`,
  ].sort())

  // GET /assets?source=all 必须 200 返回素材列表（带查询串）
  const assetsRoute = web.routes.get(`${API_PREFIX}/assets`)
  const resAssets = fakeRes()
  await assetsRoute.handler({ method: 'GET', url: `${API_PREFIX}/assets?source=all`, headers: { host: '127.0.0.1:1234' } }, resAssets)
  assert.equal(resAssets.status, 200)
  const assetsBody = JSON.parse(resAssets.body)
  assert.equal(assetsBody.ok, true)
  assert.equal(assetsBody.libraryReady, true)
  assert.ok(Array.isArray(assetsBody.assets))

  // 同一 /settings 路由支持 GET 与 POST；其它方法 405
  const settingsRoute = web.routes.get(`${API_PREFIX}/settings`)
  const resGet = fakeRes()
  await settingsRoute.handler({ method: 'GET', url: `${API_PREFIX}/settings`, headers: { host: '127.0.0.1:1234' } }, resGet)
  assert.equal(resGet.status, 200)
  assert.equal(JSON.parse(resGet.body).settings.libraryDir, libraryDir)
  const resPut = fakeRes()
  await settingsRoute.handler({ method: 'DELETE', url: `${API_PREFIX}/settings`, headers: { host: '127.0.0.1:1234' } }, resPut)
  assert.equal(resPut.status, 405)
  assert.match(resPut.headers.allow, /GET/)
  assert.match(resPut.headers.allow, /POST/)

  // 跨站来源的 POST 被拒绝
  const generateRoute = web.routes.get(`${API_PREFIX}/generate`)
  const resPost = fakeRes()
  await generateRoute.handler({ method: 'POST', url: `${API_PREFIX}/generate`, headers: { origin: 'http://evil.example', host: '127.0.0.1:1234' }, [Symbol.asyncIterator]: async function* () {} }, resPost)
  assert.equal(resPost.status, 403)
  assert.match(resPost.body, /UNTRUSTED_ORIGIN/)
})

test('未设置母文件夹时接口如实提示；手动保存后立即生效（自动建目录，拒绝相对路径）', async () => {
  await withStubServer(async ({ endpoint }) => {
    const { api, library, settingsStore } = makeApi(join(tmpdir(), 'unused'), { STUB_IMG_KEY: 'k' }, { seedDir: false })
    const st = await api.status()
    assert.equal(st.json.libraryReady, false)
    assert.equal(st.json.libraryStatus, 'not-set')
    assert.equal(st.json.libraryDir, '')
    assert.match(st.json.libraryMessage, /尚未设置母文件夹/)

    const assets = await api.assets({ query: { source: 'all' } })
    assert.equal(assets.status, 200)
    assert.equal(assets.json.libraryReady, false)
    assert.deepEqual(assets.json.assets, [])

    const gen = await api.generate({ body: { prompt: '极简台灯' } })
    assert.equal(gen.status, 400)
    assert.equal(gen.json.error, 'LIBRARY_NOT_SET')

    const bad = await api.saveSettings({ body: { libraryDir: 'relative/folder', preferences: {}, imageModels: [] } })
    assert.equal(bad.status, 400)
    assert.equal(bad.json.error, 'INVALID_LIBRARY_DIR')

    const dir = join(mkdtempSync(join(tmpdir(), 'pd-manual-')), '新建的母文件夹')
    const ok = await api.saveSettings({
      body: {
        libraryDir: dir,
        preferences: { aspect: '1:1', resolution: '1K', count: 1, negativePrompt: '', defaultModelId: '' },
        imageModels: [{ id: 'm1', label: '主力', type: 'openai', endpoint, apiKeyEnv: 'STUB_IMG_KEY', model: 'gpt-image-1', priority: 1, enabled: true }],
      },
    })
    assert.equal(ok.status, 200)
    assert.equal(ok.json.libraryReady, true)
    assert.equal(ok.json.libraryDir, dir)
    assert.ok(existsSync(dir), '保存设置时自动创建母文件夹')
    assert.equal(settingsStore.load().libraryDir, dir)

    const st2 = await api.status()
    assert.equal(st2.json.libraryReady, true)
    assert.equal(st2.json.libraryDir, dir)
    assert.equal(library.root, dir)

    // 路径随后被删除 → 找不到，须重新指定，不回退
    // （用改名模拟：Linux/Windows 上 rename 均可用）
    const moved = dir + '-moved'
    renameSync(dir, moved)
    const st3 = await api.status()
    assert.equal(st3.json.libraryReady, false)
    assert.equal(st3.json.libraryStatus, 'missing')
    assert.match(st3.json.libraryMessage, /找不到母文件夹/)
    const gen2 = await api.generate({ body: { prompt: '极简台灯' } })
    assert.equal(gen2.json.error, 'LIBRARY_NOT_FOUND')
    renameSync(moved, dir)
  })
})

test('对话中的 pd_image_generate 落在工作区项目目录，并复制一份到素材库（两边独立、允许重复）', async () => {
  await withStubServer(async ({ endpoint }) => {
    const libraryDir = join(mkdtempSync(join(tmpdir(), 'pd-chat-')), '母文件夹')
    const workspaceRoot = mkdtempSync(join(tmpdir(), 'pd-chat-ws-'))
    const dshHome = mkdtempSync(join(tmpdir(), 'pd-home-'))
    const prevHome = process.env.DSH_HOME
    const prevKey = process.env.STUB_IMG_KEY
    process.env.DSH_HOME = dshHome
    process.env.STUB_IMG_KEY = 'k'
    try {
      // 手动设置的母文件夹保存在插件数据目录 settings.json（不再有默认路径 / 不再读 config.libraryDir）
      const dataDir = join(dshHome, 'design-form-institute')
      mkdirSync(dataDir, { recursive: true })
      mkdirSync(libraryDir, { recursive: true })
      writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ version: 1, libraryDir, preferences: {}, imageModels: [] }), 'utf8')
      const tools = new Map()
      const web = fakeWebServer()
      const ctx = {
        tools: { register: (spec) => { tools.set(spec.name, spec); return () => tools.delete(spec.name) } },
        systemPrompt: { section: () => () => {} },
        get: () => undefined,
        effect: () => () => {},
        inject: (deps, cb) => { cb({ webServer: web }) },
      }
      const handle = apply(ctx, {
        installSkillsToHome: false,
        projectsDir: workspaceRoot,
        providers: { imageGenerate: { type: 'openai', endpoint, apiKeyEnv: 'STUB_IMG_KEY', model: 'gpt-image-1', timeoutMs: 5000 } },
      })
      assert.equal(handle.libraryDir, libraryDir)
      assert.equal(web.routes.size, 7)
      const result = await tools.get('pd_image_generate').execute({
        project: 'Aurora', prompt: '极简台灯', outputPath: '05_效果图/hero.png', aspect: '16:9', resolution: '1K',
      })
      assert.equal(result.ok, true)
      // 原图在工作区项目目录：<工作区>/projects(projectsDir)/Aurora/
      assert.equal(result.projectDir, join(workspaceRoot, 'Aurora'))
      const workspaceFile = join(result.projectDir, '05_效果图', 'hero.png')
      assert.ok(existsSync(workspaceFile))
      assert.equal(result.images[0].saved, true)
      assert.equal(result.backupStatus, 'ready')
      assert.equal(result.backups.length, 1)
      const backup = result.backups[0]
      assert.equal(backup.source, 'chat')
      assert.equal(backup.project, 'Aurora')
      assert.equal(backup.group, 'Aurora')
      assert.equal(backup.file, 'library/chat/Aurora/05_效果图/hero.png')
      // 素材库里的是一份独立副本：两边文件内容一致，但位于两个独立文件夹
      const backupFile = join(libraryDir, backup.file)
      assert.ok(existsSync(backupFile))
      assert.ok(readFileSync(workspaceFile).equals(readFileSync(backupFile)))
      assert.ok(!workspaceFile.startsWith(libraryDir))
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

test('母文件夹未设置时，对话生图仍落在工作区，仅跳过素材库复制并如实提示', async () => {
  await withStubServer(async ({ endpoint }) => {
    const workspaceRoot = mkdtempSync(join(tmpdir(), 'pd-chat-ws2-'))
    const dshHome = mkdtempSync(join(tmpdir(), 'pd-home2-'))
    const prevHome = process.env.DSH_HOME
    const prevKey = process.env.STUB_IMG_KEY
    process.env.DSH_HOME = dshHome
    process.env.STUB_IMG_KEY = 'k'
    try {
      const tools = new Map()
      const ctx = {
        tools: { register: (spec) => { tools.set(spec.name, spec); return () => tools.delete(spec.name) } },
        systemPrompt: { section: () => () => {} },
        get: () => undefined,
        effect: () => () => {},
      }
      apply(ctx, {
        installSkillsToHome: false,
        projectsDir: workspaceRoot,
        providers: { imageGenerate: { type: 'openai', endpoint, apiKeyEnv: 'STUB_IMG_KEY', model: 'gpt-image-1', timeoutMs: 5000 } },
      })
      const result = await tools.get('pd_image_generate').execute({
        project: 'Borealis', prompt: '落地灯', outputPath: '05_效果图/lamp.png',
      })
      assert.equal(result.ok, true)
      assert.equal(result.projectDir, join(workspaceRoot, 'Borealis'))
      assert.ok(existsSync(join(workspaceRoot, 'Borealis', '05_效果图', 'lamp.png')))
      assert.equal(result.backupStatus, 'not-set')
      assert.deepEqual(result.backups, [])
      assert.match(result.backupMessage, /未复制到素材库/)
    } finally {
      if (prevHome === undefined) delete process.env.DSH_HOME
      else process.env.DSH_HOME = prevHome
      if (prevKey === undefined) delete process.env.STUB_IMG_KEY
      else process.env.STUB_IMG_KEY = prevKey
    }
  })
})

test('工作台 API：扫描已安装插件生图工具，保存为来源后用插件工具生成并登记素材库', async () => {
  const libraryDir = join(mkdtempSync(join(tmpdir(), 'pd-api-plugin-')), '母文件夹')
  const received = []
  const pluginTool = {
    name: 'plugin_a_generate_image',
    description: 'Generate a product image',
    parameters: { type: 'object', properties: { prompt: { type: 'string' }, size: { type: 'string' } }, required: ['prompt'] },
    async execute(args) {
      received.push(args)
      return { images: [{ b64_json: PNG_B64 }] }
    },
  }
  const { api, settingsStore } = makeApi(libraryDir, {}, { tools: [pluginTool] })

  const scan = await api.sources()
  assert.equal(scan.status, 200)
  assert.ok(scan.json.discovered.some((t) => t.name === pluginTool.name))

  const saved = await api.saveSettings({
    body: {
      libraryDir,
      preferences: { defaultSourceId: 'p_plugin' },
      imageSources: [{ id: 'p_plugin', type: 'plugin', label: '插件 A 生图', tool: pluginTool.name, enabled: true }],
      fallback: true,
    },
  })
  assert.equal(saved.status, 200)
  assert.equal(settingsStore.load().imageSources[0].tool, pluginTool.name)

  const st = await api.status()
  assert.equal(st.json.configured, true)
  assert.equal(st.json.sources[0].type, 'plugin')
  assert.ok(st.json.discoveredTools.length >= 1)

  const gen = await api.generate({ body: { prompt: '极简台灯', aspect: '1:1', resolution: '1K', count: 1 } })
  assert.equal(gen.status, 200)
  assert.equal(gen.json.model.sourceType, 'plugin')
  assert.equal(gen.json.provider, 'plugin:' + pluginTool.name)
  assert.equal(received.length, 1)
  assert.equal(received[0].prompt, '极简台灯')
  assert.equal(gen.json.assets.length, 1)
  assert.ok(existsSync(join(libraryDir, gen.json.assets[0].file)))
})

test('保存空来源列表仍返回可用的内置来源；/file 拒绝缺失素材', async () => {
  await withStubServer(async () => {
    const libraryDir = join(mkdtempSync(join(tmpdir(), 'pd-api-guard-')), '母文件夹')
    const { api, settingsStore } = makeApi(libraryDir)
    const saved = await api.saveSettings({ body: { imageSources: [] } })
    assert.equal(saved.status, 200)
    assert.equal(saved.json.settings.imageSources.length, 1)
    assert.equal(settingsStore.load().imageSources[0].type, 'builtin')

    const res = fakeRes()
    const out = await api.file({ query: { id: 'not-exist' }, res })
    assert.equal(out.status, 404)
    assert.equal(res.status, 0)
  })
})
