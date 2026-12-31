import test from 'node:test'
import assert from 'node:assert/strict'

function stubReact() {
  return {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (v) => [typeof v === 'function' ? v() : v, () => {}],
    useEffect: () => {},
    useCallback: (fn) => fn,
    useRef: (v) => ({ current: v }),
  }
}

async function loadClientDefinition() {
  const loaded = []
  globalThis.window = { __ModuleLoader__: { load: (def) => loaded.push(def) } }
  const url = new URL('../client/client.js', import.meta.url)
  url.searchParams.set('t', String(Date.now()) + Math.random())
  await import(url.href)
  assert.equal(loaded.length, 1)
  return loaded[0]
}

test('client.js 以 ModuleLoader 格式声明，并注册左侧入口 / 主面板 / 设置分区', async () => {
  const def = await loadClientDefinition()
  assert.equal(def.id, 'dsh-design-form-institute')
  assert.equal(typeof def.factory, 'function')
  const exportsObj = def.factory((name) => {
    assert.equal(name, 'react')
    return stubReact()
  })
  assert.equal(typeof exportsObj.apply, 'function')
  assert.deepEqual(exportsObj.inject, ['slots'])
  assert.equal(exportsObj.PANEL_ID, 'design-form-institute')

  const entered = []
  const registered = []
  const ctx = {
    slots: {
      inject: (slotName, cb) => { entered.push(slotName); return cb() },
      register: (spec, component) => { registered.push({ spec, component }); return () => {} },
    },
  }
  const dispose = exportsObj.apply(ctx)
  assert.deepEqual(entered, ['main', 'sidebar.panellist', 'settings.section'])
  const byName = Object.fromEntries(registered.map((r) => [r.spec.name, r]))
  assert.equal(byName['sidebar.panellist'].spec.id, 'design-form-institute')
  assert.equal(byName['sidebar.panellist'].spec.label(), '造形研究院')
  assert.equal(byName['main'].spec.key, 'design-form-institute')
  assert.equal(byName['settings.section'].spec.id, 'design-form-institute')
  assert.equal(byName['settings.section'].spec.label(), '造形研究院')
  assert.equal(typeof dispose, 'function')

  // 侧边栏图标组件可直接调用（无 hooks）
  const icon = byName['sidebar.panellist'].component({ size: 16 })
  assert.ok(icon && icon.type)
  // 主面板组件可调用（只返回元素树，不触发 hooks 渲染）
  const panel = byName['main'].component({})
  assert.ok(panel && panel.type)
})

test('工作台修复回归：自动来源不锁定 sourceId（失败回退生效），来源/模型监听 id 集合而非长度', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('../client/client.js', import.meta.url), 'utf8')
  assert.match(src, /const sourceKey = sources\.map/)
  assert.match(src, /const modelKey = models\.map/)
  assert.match(src, /const explicitSourceId = sourceId && sourceId !== autoSourceId \? sourceId : ''/)
  assert.match(src, /sourceId: explicitSourceId/)
})
