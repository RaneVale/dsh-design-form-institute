import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = new URL('../', import.meta.url)
const PKG = JSON.parse(readFileSync(new URL('package.json', ROOT), 'utf8'))
const zh = JSON.parse(readFileSync(new URL('locale/zh.json', ROOT), 'utf8'))
const en = JSON.parse(readFileSync(new URL('locale/en.json', ROOT), 'utf8'))

test('DSH 0.3.0 展示元数据：名称为「dsh-Design Form Institute」', () => {
  assert.equal(zh.meta.title, 'dsh-Design Form Institute')
  assert.ok(zh.meta.description.includes('dsh-Design Form Institute'))
  assert.ok(typeof en.meta.title === 'string' && en.meta.title.length > 0)
  assert.ok(typeof en.meta.description === 'string' && en.meta.description.length > 0)
})

test('locale 与 icon 通过 package.json exports 导出并纳入打包清单', () => {
  assert.equal(PKG.exports['./locale/*.json'], './locale/*.json')
  assert.equal(PKG.exports['./icon'], './icon.svg')
  assert.equal(PKG.icon, 'icon.svg')
  assert.ok(PKG.files.includes('locale/*.json'))
  assert.ok(PKG.files.includes('icon.svg'))
  assert.ok(statSync(new URL('icon.svg', ROOT)).size <= 256 * 1024)
})

test('图标为自包含 SVG，不含脚本、字体或外部资源', () => {
  const svg = readFileSync(new URL('icon.svg', ROOT), 'utf8')
  assert.match(svg, /^<svg\b/)
  assert.match(svg, /viewBox="0 0 128 128"/)
  const withoutXmlns = svg.replace('xmlns="http://www.w3.org/2000/svg"', '')
  assert.ok(!/<script|<text|@font-face|https?:\/\//i.test(withoutXmlns))
})
