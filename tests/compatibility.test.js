import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { compareSemver, satisfiesMin } from '../src/semver.js'

const PKG = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

test('DSH 版本下限为 0.3.0-rc.1 且无上限', () => {
  assert.equal(PKG.engines.dsh, '>=0.3.0-rc.1')
})

test('兼容 0.3.0-rc.1 及以上全部 DSH 版本，拒绝 0.2.x 与更早 rc', () => {
  const range = PKG.engines.dsh
  const expected = {
    '0.2.2': false,
    '0.2.9': false,
    '0.3.0-alpha.1': false,
    '0.3.0-rc.0': false,
    '0.3.0-rc.1': true,
    '0.3.0-rc.3': true,
    '0.3.0': true,
    '0.3.9': true,
    '0.4.0-rc.1': true,
    '0.4.0-rc.2': true,
    '0.4.0': true,
    '0.4.1-alpha.1': true,
    '1.0.0': true,
    '2.5.0': true,
  }
  for (const [version, ok] of Object.entries(expected)) {
    assert.equal(satisfiesMin(version, range), ok, `${version} 对 ${range} 的判定`)
  }
})

test('SemVer 预发布排序遵循规范', () => {
  assert.ok(compareSemver('0.3.0-rc.1', '0.3.0-rc.0') > 0)
  assert.ok(compareSemver('0.3.0-rc.1', '0.3.0-rc.3') < 0)
  assert.ok(compareSemver('0.3.0-rc.3', '0.3.0') < 0)
  assert.ok(compareSemver('0.3.0-rc.2', '0.3.0-rc.10') < 0)
  assert.equal(compareSemver('0.3.0', '0.3.0'), 0)
})

test('不额外声明 @deepseek-ai/dsh* peer 范围，避免与 engines.dsh 冲突', () => {
  for (const dep of Object.keys(PKG.peerDependencies ?? {})) {
    assert.ok(!/^@deepseek-ai\/dsh(-|$)/.test(dep))
  }
})
