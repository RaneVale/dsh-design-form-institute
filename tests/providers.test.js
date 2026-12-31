import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createProviders } from '../src/providers.js'
import { normalizeConfig } from '../src/config.js'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

function configFor(type, endpoint) {
  return normalizeConfig({
    providers: {
      imageGenerate: { type, endpoint, apiKeyEnv: 'K', model: 'm', timeoutMs: 5000 },
      vlmAnalyze: { type, endpoint, apiKeyEnv: 'K', model: 'v', timeoutMs: 5000 },
      webResearch: { type, endpoint, apiKeyEnv: 'K', model: 'w', timeoutMs: 5000 },
    },
  })
}

async function closedEndpoint() {
  const server = http.createServer((_req, res) => res.end('{}'))
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const endpoint = `http://127.0.0.1:${server.address().port}/api`
  await new Promise((r) => server.close(r))
  return endpoint
}

test('VLM 与检索 provider 网络异常时返回结构化错误，不抛出未捕获异常', async () => {
  const endpoint = await closedEndpoint()
  const providers = createProviders(configFor('openai', endpoint), { K: 'test' })
  const dir = mkdtempSync(join(tmpdir(), 'pd-prov-'))
  const img = join(dir, 'a.png')
  writeFileSync(img, PNG)

  const vlm = await providers.vlmAnalyze({ imagePaths: [img], prompt: '评审' })
  assert.equal(vlm.ok, false)
  assert.equal(vlm.error, 'PROVIDER_REQUEST_FAILED')

  const web = await providers.webResearch({ query: '调研' })
  assert.equal(web.ok, false)
  assert.equal(web.error, 'PROVIDER_REQUEST_FAILED')

  const missing = await providers.vlmAnalyze({ imagePaths: [join(dir, 'missing.png')], prompt: '评审' })
  assert.equal(missing.ok, false)
  assert.equal(missing.error, 'IMAGE_FILE_MISSING')
})

test('不支持 AbortSignal.timeout 的 Node 18 早期版本仍能调用 provider', async () => {
  const server = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => res.writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ data: [{ b64_json: PNG.toString('base64') }] })))
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const endpoint = `http://127.0.0.1:${server.address().port}/gen`
  const original = AbortSignal.timeout
  try {
    AbortSignal.timeout = undefined
    const providers = createProviders(configFor('openai', endpoint), { K: 'test' })
    const out = join(mkdtempSync(join(tmpdir(), 'pd-prov-18-')), 'out.png')
    const res = await providers.imageGenerate({ prompt: '台灯', outputPath: out })
    assert.equal(res.ok, true)
    assert.equal(res.images[0].saved, true)
  } finally {
    AbortSignal.timeout = original
    await new Promise((r) => server.close(r))
  }
})
