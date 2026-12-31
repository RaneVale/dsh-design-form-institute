import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  discoverPluginImageTools, mapToolArgs, extractImages, generateViaPluginTool, createImageRouter,
} from '../src/image-router.js'
import { createSettingsStore, listImageSources, pickImageSource } from '../src/settings.js'
import { createProviders } from '../src/providers.js'
import { normalizeConfig } from '../src/config.js'

const PNG_1 = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6300010000050001', 'hex')

function fakeTools(defs) {
  return {
    visible: () => defs,
    registered: (name) => defs.find((d) => d.name === name) ?? null,
    get: (name) => defs.find((d) => d.name === name) ?? null,
  }
}

test('发现已安装插件的生图工具：识别命名与描述，排除本插件工具与非生图工具', () => {
  const tools = fakeTools([
    { name: 'pd_image_generate', description: 'S5 效果图生成', parameters: { properties: {} } },
    { name: 'plugin_a_generate_image', description: 'Generate a product image', parameters: { properties: { prompt: { type: 'string' } } } },
    { name: 'plugin_b_draw', description: 'AI 绘画', parameters: { properties: { text: { type: 'string' } } } },
    { name: 'plugin_c_search', description: 'Search image metadata', parameters: { properties: {} } },
    { name: 'vlm_analyze_image', description: 'Analyze an image', parameters: { properties: {} } },
    { name: 'bash', description: 'run shell command', parameters: { properties: {} } },
    { name: 'weird_tool', description: '文生图：根据文字生成图片', parameters: { properties: { prompt: { type: 'string' } } } },
  ])
  const found = discoverPluginImageTools(tools)
  const names = found.map((t) => t.name)
  assert.deepEqual(names.sort(), ['plugin_a_generate_image', 'plugin_b_draw', 'weird_tool'])
  assert.ok(!names.includes('pd_image_generate'))
})

test('兼容 DSH 0.4 ToolRegistry：仅提供 getAll()/get()，无 visible()/registered()', async () => {
  const defs = [
    { name: 'plugin_a_generate_image', description: 'Generate product image', parameters: { properties: { prompt: { type: 'string' } } }, execute: async () => ({ ok: true }) },
    { name: 'bash', description: 'run shell', parameters: { properties: {} }, execute: async () => null },
  ]
  const tools04 = {
    getAll: () => defs,
    get: (name) => defs.find((d) => d.name === name) ?? null,
  }
  assert.deepEqual(discoverPluginImageTools(tools04).map((t) => t.name), ['plugin_a_generate_image'])
  const dir = mkdtempSync(join(tmpdir(), 'dfi-04-'))
  const target = join(dir, 'out.png')
  const result = await generateViaPluginTool(tools04, { tool: 'plugin_a_generate_image', label: '插件 A', id: 'plugin-a' }, {
    prompt: '极简台灯', outputPath: target,
  })
  assert.equal(result.ok, false)
  assert.equal(result.error, 'PLUGIN_NO_IMAGE')
})

test('按目标工具 schema 映射参数，负向词与必填字段处理正确', () => {
  const args = { prompt: '极简台灯', negativePrompt: '杂乱背景', size: '1024x1024', n: 2, seed: 42, outputPath: '/tmp/out.png', aspect: '1:1', resolution: '1K' }
  const openaiLike = {
    parameters: {
      type: 'object',
      properties: { prompt: { type: 'string' }, n: { type: 'integer' }, size: { type: 'string', enum: ['512x512', '1024x1024'] } },
      required: ['prompt'],
    },
  }
  const mapped = mapToolArgs(openaiLike, args)
  assert.equal(mapped.args.prompt, '极简台灯\n\n避免出现：杂乱背景')
  assert.equal(mapped.args.size, '1024x1024')
  assert.equal(mapped.args.n, 2)
  assert.deepEqual(mapped.missing, [])

  const custom = {
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string' }, negative_prompt: { type: 'string' }, aspectRatio: { type: 'string' },
        numImages: { type: 'integer' }, savePath: { type: 'string' }, seed: { type: 'integer' },
      },
      required: ['text', 'savePath'],
    },
  }
  const m2 = mapToolArgs(custom, args)
  assert.equal(m2.args.text, '极简台灯')
  assert.equal(m2.args.negative_prompt, '杂乱背景')
  assert.equal(m2.args.aspectRatio, '1:1')
  assert.equal(m2.args.numImages, 2)
  assert.equal(m2.args.savePath, '/tmp/out.png')
  assert.equal(m2.args.seed, 42)
  assert.equal(m2.args.prompt, undefined)

  const strict = { parameters: { type: 'object', properties: { prompt: { type: 'string' } }, required: ['prompt', 'apiToken'] } }
  assert.deepEqual(mapToolArgs(strict, args).missing, ['apiToken'])
})

test('从多种工具返回结构中提取图片（data URL / 本地文件 / MCP 文本 / base64）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pd-extract-'))
  const file = join(dir, 'a.png')
  writeFileSync(file, PNG_1)
  const extracted = extractImages({
    content: [
      { type: 'text', text: '已生成 ![result](' + file + ')' },
      { type: 'text', text: 'data:image/png;base64,' + PNG_1.toString('base64') },
    ],
    b64_json: PNG_1.toString('base64'),
  })
  assert.ok(extracted.some((x) => x.type === 'file' && x.payload === file))
  assert.ok(extracted.some((x) => x.type === 'dataUrl' && x.payload.startsWith('data:image/png;base64,')))
  assert.ok(extracted.some((x) => x.type === 'buffer' && x.payload.equals(PNG_1)))
  const opaque = Buffer.alloc(1200, 0x41).toString('base64')
  assert.ok(extractImages({ b64_json: opaque }).some((x) => x.type === 'base64' && x.payload === opaque))
})

test('调用已安装插件工具生图，结果落盘为统一格式', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pd-plugin-gen-'))
  const target = join(dir, 'out.png')
  const tool = {
    name: 'plugin_a_generate_image',
    description: 'Generate a product image',
    parameters: { type: 'object', properties: { prompt: { type: 'string' }, size: { type: 'string' } }, required: ['prompt'] },
    async execute(args) {
      assert.match(args.prompt, /极简台灯/)
      return { images: [{ b64_json: PNG_1.toString('base64') }] }
    },
  }
  const res = await generateViaPluginTool(fakeTools([tool]), {
    id: 'p1', type: 'plugin', tool: tool.name, label: '插件 A 生图', timeoutMs: 5000,
  }, { prompt: '极简台灯', negativePrompt: '水印', size: '1024x1024', outputPath: target, n: 1 })
  assert.equal(res.ok, true)
  assert.equal(res.sourceType, 'plugin')
  assert.equal(res.tool, tool.name)
  assert.equal(res.images.length, 1)
  assert.equal(res.images[0].saved, true)
  assert.ok(readFileSync(target).equals(PNG_1))

  const missing = await generateViaPluginTool(fakeTools([]), { tool: 'no_such_tool', label: 'x', timeoutMs: 5000 }, { prompt: 'x', outputPath: target })
  assert.equal(missing.ok, false)
  assert.equal(missing.error, 'PLUGIN_TOOL_NOT_FOUND')
})

test('生图来源优先级、失败自动回退与指定来源不回退', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pd-router-'))
  const dataDir = mkdtempSync(join(tmpdir(), 'pd-router-data-'))
  const settingsStore = createSettingsStore({ dataDir })
  const calls = []

  const pluginTool = {
    name: 'plugin_a_generate_image',
    description: 'Generate a product image',
    parameters: { type: 'object', properties: { prompt: { type: 'string' } }, required: ['prompt'] },
    async execute(args) {
      calls.push('plugin:' + args.prompt)
      return { content: [{ type: 'text', text: join(dir, 'from-plugin.png') }] }
    },
  }
  writeFileSync(join(dir, 'from-plugin.png'), PNG_1)
  const config = normalizeConfig({})
  const providers = createProviders(config, {}, {
    resolveImage: () => ({ id: 'm1', label: '内置模型', type: 'custom', endpoint: 'http://127.0.0.1:1', model: 'x', timeoutMs: 1000 }),
  })
  // 覆盖内置生图，记录调用
  providers.imageGenerate = async (req) => {
    calls.push('builtin:' + req.prompt)
    writeFileSync(req.outputPath, PNG_1)
    return { ok: true, provider: 'custom', model: 'x', modelId: 'm1', modelLabel: '内置模型', size: req.size, images: [{ outputPath: req.outputPath, saved: true }] }
  }
  settingsStore.save({
    libraryDir: '',
    preferences: { defaultSourceId: 'src_plugin' },
    imageModels: [],
    imageSources: [
      { id: 'src_plugin', type: 'plugin', label: '插件 A', tool: pluginTool.name, enabled: true },
      { id: 'src_builtin', type: 'builtin', label: '自带 API', enabled: true },
    ],
    fallback: true,
  })
  const router = createImageRouter({ ctx: { tools: fakeTools([pluginTool]) }, settingsStore, providers, config })

  const r1 = await router.generate({ prompt: '台灯', outputPath: join(dir, 'r1.png'), size: '1024x1024' })
  assert.equal(r1.ok, true)
  assert.equal(r1.sourceId, 'src_plugin')
  assert.deepEqual(calls, ['plugin:台灯'])
  assert.ok(existsSync(join(dir, 'r1.png')))

  // 插件工具报错 → 自动回退到内置来源
  pluginTool.execute = async () => { throw new Error('插件服务暂不可用') }
  const r2 = await router.generate({ prompt: '台灯2', outputPath: join(dir, 'r2.png'), size: '1024x1024' })
  assert.equal(r2.ok, true)
  assert.equal(r2.sourceId, 'src_builtin')
  assert.equal(r2.attempts.length, 2)
  assert.equal(r2.attempts[0].error, 'PLUGIN_TOOL_FAILED')

  // 指定来源时不回退
  const r3 = await router.generate({ prompt: '台灯3', outputPath: join(dir, 'r3.png'), size: '1024x1024', sourceId: 'src_plugin' })
  assert.equal(r3.ok, false)
  assert.equal(r3.attempts.length, 1)
  assert.equal(r3.error, 'PLUGIN_TOOL_FAILED')
})

test('设置中的生图来源持久化，旧设置自动补内置来源', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'pd-src-settings-'))
  const s = createSettingsStore({ dataDir })
  assert.equal(s.load().imageSources.length, 1)
  assert.equal(s.load().imageSources[0].type, 'builtin')
  assert.equal(s.load().fallback, true)
  s.save({
    libraryDir: '',
    preferences: { defaultSourceId: 'p1' },
    imageModels: [],
    imageSources: [
      { id: 'p1', type: 'plugin', tool: 'plugin_a_generate_image', label: '插件 A' },
      { id: 'b1', type: 'builtin', label: '自带 API' },
    ],
    fallback: false,
  })
  const loaded = s.load()
  assert.equal(loaded.imageSources.length, 2)
  assert.equal(loaded.fallback, false)
  assert.equal(pickImageSource(loaded, '').id, 'p1')
  assert.equal(pickImageSource(loaded, 'b1').id, 'b1')
  assert.throws(() => s.save({ libraryDir: '', preferences: {}, imageModels: [], imageSources: [{ type: 'plugin', tool: '' }] }), /工具名/)
  assert.equal(listImageSources({}).length, 1)
})

test('任意字段名都能提取图片，且跳过输入回显字段避免误提取 prompt 中的 URL', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pd-extract-keys-'))
  const file = join(dir, 'result.png')
  writeFileSync(file, PNG_1)
  const extracted = extractImages({
    prompt: '参考 https://example.com/reference.png 的风格',
    result: file,
    image_data: 'data:image/png;base64,' + PNG_1.toString('base64'),
    generated_files: [{ generated_path: file }],
  })
  assert.ok(extracted.some((x) => x.type === 'file' && x.payload === file))
  assert.ok(extracted.some((x) => x.type === 'dataUrl'))
  assert.ok(!extracted.some((x) => x.type === 'url' && String(x.payload).includes('example.com')))
})

test('JSON 字符串解析失败时仍按文本提取夹带的图片路径', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pd-extract-text-'))
  const file = join(dir, 'broken.png')
  writeFileSync(file, PNG_1)
  const extracted = extractImages({ content: [{ type: 'text', text: '{not-json 结果见 ' + file + ' }' }] })
  assert.ok(extracted.some((x) => x.type === 'file' && x.payload === file))
})

test('多图保存序号连续，不因下载失败的 URL 跳号', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pd-save-seq-'))
  const a = join(dir, 'a.png')
  const c = join(dir, 'c.png')
  writeFileSync(a, PNG_1)
  writeFileSync(c, PNG_1)
  const out = join(dir, 'out.png')
  const tool = {
    name: 'plugin_multi_image',
    description: 'generate images',
    parameters: { type: 'object', properties: { prompt: { type: 'string' } }, required: ['prompt'] },
    async execute() {
      return { result: [a, 'http://127.0.0.1:1/unreachable.png', c] }
    },
  }
  const res = await generateViaPluginTool(fakeTools([tool]), { tool: tool.name, label: 'A', id: 'p', timeoutMs: 1500 }, {
    prompt: 'x', outputPath: out,
  })
  assert.equal(res.ok, true)
  assert.equal(res.images.length, 2)
  assert.equal(res.images[0].outputPath, out)
  assert.equal(res.images[1].outputPath, join(dir, 'out-2.png'))
  assert.ok(existsSync(join(dir, 'out-2.png')))
  assert.ok(!existsSync(join(dir, 'out-3.png')))
})
