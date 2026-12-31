/*
 * 造形研究院（dsh-Design Form Institute）— 浏览器端工作台（无需构建步骤）
 *
 * 由 DSH ModuleLoader 以 lazy-CJS 方式加载：工厂函数里只 require('react')，
 * 其余能力（slots / layout）由宿主通过 cordis 服务注入。
 *
 * 注册三个位置：
 *   sidebar.panellist  —— 左侧固定入口「造形研究院」
 *   main               —— 主面板：图片工作台 / 素材库 / 设置
 *   settings.section   —— 设置弹窗左侧一级菜单「造形研究院」
 *
 * 数据全部走同源 HTTP API：/dsh-design-form-institute/api/*
 */
window.__ModuleLoader__.load({
  id: 'dsh-design-form-institute',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports

    const React = require('react')
    const h = React.createElement
    const useState = React.useState
    const useEffect = React.useEffect
    const useCallback = React.useCallback
    const useRef = React.useRef

    const API = '/dsh-design-form-institute/api'
    const PANEL_ID = 'design-form-institute'
    const CSS_ID = 'dsh-design-form-institute'

    const CSS = `
.dfi-root { height: 100%; overflow: auto; padding: 18px 22px 32px; box-sizing: border-box;
  background: var(--dsw-alias-bg-base, var(--dsw-alias-bg-layer-1, Canvas));
  color: var(--dsw-alias-label-primary, CanvasText);
  font-family: inherit; font-size: 13px; line-height: 1.55; }
.dfi-root * { box-sizing: border-box; }
.dfi-head { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-bottom: 14px; }
.dfi-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
.dfi-logo { width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; flex: none;
  background: var(--dsw-alias-brand-primary, #4d6bfe); color: var(--dsw-alias-label-primary-foreground, #fff); }
.dfi-title { font-size: 16px; font-weight: 600; margin: 0; line-height: 1.3; }
.dfi-sub { font-size: 12px; color: var(--dsw-alias-label-tertiary, GrayText); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 46vw; }
.dfi-tabs { display: inline-flex; padding: 3px; gap: 2px; border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.12));
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.28)); }
.dfi-tab { border: none; background: transparent; cursor: pointer; padding: 6px 14px; border-radius: 8px;
  font-size: 13px; color: var(--dsw-alias-label-secondary, GrayText); font-family: inherit; white-space: nowrap; }
.dfi-tab.on { background: var(--dsw-alias-brand-primary, #4d6bfe); color: var(--dsw-alias-label-primary-foreground, #fff); }
.dfi-spacer { flex: 1 1 auto; }
.dfi-btn { border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.35)); border-radius: 8px; cursor: pointer;
  padding: 6px 12px; font-size: 12px; font-family: inherit; line-height: 1.4;
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.10)); color: var(--dsw-alias-label-primary, CanvasText); }
.dfi-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.2)); }
.dfi-btn:disabled { opacity: .5; cursor: not-allowed; }
.dfi-btn.primary { background: var(--dsw-alias-brand-primary, #4d6bfe); border-color: transparent;
  color: var(--dsw-alias-label-primary-foreground, #fff); font-weight: 500; }
.dfi-btn.primary:hover { filter: brightness(1.06); }
.dfi-btn.danger { color: var(--dsw-alias-state-error-primary, #d33); }
.dfi-btn.big { padding: 10px 16px; font-size: 13px; width: 100%; }
.dfi-layout { display: grid; grid-template-columns: minmax(320px, 420px) minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 980px) { .dfi-layout { grid-template-columns: minmax(0, 1fr); } }
.dfi-panel { border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.28)); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1, Canvas); padding: 14px; }
.dfi-panel h3 { margin: 0 0 10px; font-size: 13px; font-weight: 600; }
.dfi-field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 10px; }
.dfi-label { font-size: 12px; color: var(--dsw-alias-label-secondary, GrayText); display: flex; justify-content: space-between; gap: 8px; }
.dfi-hint { font-size: 11px; color: var(--dsw-alias-label-tertiary, GrayText); }
.dfi-input, .dfi-select, .dfi-textarea { width: 100%; font-family: inherit; font-size: 13px; color: var(--dsw-alias-label-primary, CanvasText);
  background: var(--dsw-alias-bg-base, var(--dsw-alias-bg-layer-2, Canvas)); border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.35));
  border-radius: 8px; padding: 7px 9px; outline: none; }
.dfi-input:focus, .dfi-select:focus, .dfi-textarea:focus { border-color: var(--dsw-alias-brand-primary, #4d6bfe); }
.dfi-textarea { resize: vertical; min-height: 96px; line-height: 1.6; }
.dfi-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.dfi-row3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
.dfi-notice { border-radius: 10px; padding: 9px 11px; font-size: 12px; margin-bottom: 12px; line-height: 1.6;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.3));
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.08)); color: var(--dsw-alias-label-secondary, GrayText); }
.dfi-notice.warn { border-color: var(--dsw-alias-state-warn-primary, #c98a00);
  background: var(--dsw-alias-state-warn-tertiary, rgba(201,138,0,.10)); color: var(--dsw-alias-label-primary, CanvasText); }
.dfi-notice.err { border-color: var(--dsw-alias-state-error-primary, #d33);
  background: rgba(211,51,51,.08); color: var(--dsw-alias-label-primary, CanvasText); }
.dfi-notice.ok { border-color: var(--dsw-alias-state-success-primary, #2a9d5c);
  background: rgba(42,157,92,.08); color: var(--dsw-alias-label-primary, CanvasText); }
.dfi-notice .dfi-btn { margin-left: 8px; }
.dfi-empty { border: 1px dashed var(--dsw-alias-border-l3, rgba(128,128,128,.4)); border-radius: 12px; padding: 40px 20px;
  text-align: center; color: var(--dsw-alias-label-tertiary, GrayText); font-size: 13px; }
.dfi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px; }
.dfi-card { border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.28)); border-radius: 10px; overflow: hidden;
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.06)); display: flex; flex-direction: column; }
.dfi-card img { width: 100%; aspect-ratio: 1 / 1; object-fit: cover; display: block;
  background: var(--dsw-alias-bg-layer-3, rgba(128,128,128,.15)); cursor: zoom-in; }
.dfi-card .dfi-meta { padding: 8px 9px; font-size: 11px; color: var(--dsw-alias-label-secondary, GrayText); line-height: 1.5; }
.dfi-card .dfi-meta b { color: var(--dsw-alias-label-primary, CanvasText); font-weight: 500; display: block;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dfi-badge { display: inline-block; padding: 1px 7px; border-radius: 99px; font-size: 11px; line-height: 1.6; margin-right: 5px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.35)); color: var(--dsw-alias-label-secondary, GrayText); }
.dfi-badge.workbench { border-color: var(--dsw-alias-brand-primary, #4d6bfe); color: var(--dsw-alias-brand-primary, #4d6bfe); }
.dfi-badge.project { border-color: var(--dsw-alias-state-success-primary, #2a9d5c); color: var(--dsw-alias-state-success-primary, #2a9d5c); }
.dfi-badge.chat { border-color: var(--dsw-alias-state-warn-primary, #c98a00); color: var(--dsw-alias-state-warn-primary, #c98a00); }
.dfi-chips { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; align-items: center; }
.dfi-chip { border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.35)); background: transparent; border-radius: 99px;
  padding: 4px 12px; font-size: 12px; cursor: pointer; color: var(--dsw-alias-label-secondary, GrayText); font-family: inherit; }
.dfi-chip.on { background: var(--dsw-alias-brand-primary, #4d6bfe); border-color: transparent; color: var(--dsw-alias-label-primary-foreground, #fff); }
.dfi-lightbox { position: fixed; inset: 0; z-index: 9999; background: rgba(0, 0, 0, .78);
  display: flex; align-items: center; justify-content: center; padding: 28px; cursor: zoom-out; }
.dfi-lightbox-inner { max-width: 92vw; max-height: 92vh; display: flex; flex-direction: column; gap: 10px; cursor: default; }
.dfi-lightbox img { max-width: 100%; max-height: 76vh; object-fit: contain; border-radius: 10px; background: #111; }
.dfi-lightbox .dfi-lb-meta { color: #f2f2f2; font-size: 12px; line-height: 1.6; max-width: 76vw; word-break: break-word; }
.dfi-lightbox .dfi-lb-meta b { color: #fff; font-weight: 600; }
.dfi-model { border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.28)); border-radius: 10px; padding: 12px;
  margin-bottom: 10px; background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.05)); }
.dfi-model-head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
.dfi-model-head input[type=checkbox] { margin: 0; }
.dfi-model-idx { font-size: 12px; font-weight: 600; }
.dfi-model-actions { margin-left: auto; display: flex; gap: 6px; }
.dfi-section-title { font-size: 13px; font-weight: 600; margin: 18px 0 8px; }
.dfi-kv { font-size: 12px; color: var(--dsw-alias-label-secondary, GrayText); word-break: break-all; }
.dfi-kv code { font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 12px;
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.1)); padding: 1px 5px; border-radius: 5px; }
.dfi-kbd { font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 11px; }
.dfi-icon { display: inline-flex; align-items: center; justify-content: center; }
`

    function ensureCss() {
      if (typeof document === 'undefined') return
      if (document.querySelector('style[data-plugin-css="' + CSS_ID + '"]')) return
      const tag = document.createElement('style')
      tag.dataset.plugin = 'dsh-design-form-institute'
      tag.dataset.pluginCss = CSS_ID
      tag.textContent = CSS
      document.head.appendChild(tag)
    }

    async function request(path, options) {
      const opts = Object.assign({ headers: { 'content-type': 'application/json' } }, options || {})
      let res
      try {
        res = await fetch(API + path, opts)
      } catch (e) {
        const err = new Error('无法连接工作台服务：' + (e && e.message ? e.message : String(e)))
        err.code = 'NETWORK_ERROR'
        throw err
      }
      let data = null
      try { data = await res.json() } catch (e) { data = null }
      if (!res.ok || (data && data.ok === false)) {
        const message = (data && (data.message || data.error)) || ('请求失败（HTTP ' + res.status + '）')
        const err = new Error(message)
        err.code = (data && data.error) || 'HTTP_' + res.status
        err.status = res.status
        throw err
      }
      return data
    }

    function fileUrl(asset) {
      return API + '/file?id=' + encodeURIComponent(asset.id)
    }

    const SOURCE_LABEL = { workbench: '工作台', project: '项目', chat: '对话备份' }

    function fmtTime(iso) {
      if (!iso) return ''
      try {
        const d = new Date(iso)
        const p = (n) => String(n).padStart(2, '0')
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
      } catch (e) { return String(iso) }
    }

    function Logo(props) {
      const s = (props && props.size) || 18
      return h('span', { className: 'dfi-icon', style: { width: s + 'px', height: s + 'px' } },
        h('svg', { width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
          h('path', { d: 'M4 20V9l8-5 8 5v11' }),
          h('path', { d: 'M9 20v-6h6v6' }),
          h('circle', { cx: 12, cy: 10, r: 1.1, fill: 'currentColor', stroke: 'none' })))
    }

    function Lightbox(props) {
      const asset = props.asset
      if (!asset) return null
      const onKey = (e) => { if (e.key === 'Escape') props.onClose() }
      useEffect(() => {
        const handler = (e) => onKey(e)
        if (typeof window !== 'undefined') window.addEventListener('keydown', handler)
        return () => { if (typeof window !== 'undefined') window.removeEventListener('keydown', handler) }
      }, [])
      return h('div', { className: 'dfi-lightbox', onClick: props.onClose },
        h('div', { className: 'dfi-lightbox-inner', onClick: (e) => e.stopPropagation() },
          h('img', { src: fileUrl(asset), alt: asset.name }),
          h('div', { className: 'dfi-lb-meta' },
            h('b', null, asset.name), ' · ', SOURCE_LABEL[asset.source] || asset.source || '',
            asset.project ? ' · 项目：' + asset.project : '',
            asset.group ? ' · ' + asset.group : '',
            h('br'),
            fmtTime(asset.createdAt), asset.model ? ' · 模型：' + asset.model : '',
            asset.aspect ? ' · ' + asset.aspect : '', asset.resolution ? ' ' + asset.resolution : '',
            asset.width && asset.height ? ' · ' + asset.width + '×' + asset.height : '',
            asset.prompt ? h('div', { style: { marginTop: '6px' } }, '提示词：' + asset.prompt) : null,
            asset.negativePrompt ? h('div', null, '负向：' + asset.negativePrompt) : null)))
    }

    function AssetCard(props) {
      const a = props.asset
      return h('div', { className: 'dfi-card' },
        h('img', { src: fileUrl(a), alt: a.name, loading: 'lazy', onClick: () => props.onZoom(a) }),
        h('div', { className: 'dfi-meta' },
          h('b', { title: a.name }, a.name),
          h('span', { className: 'dfi-badge ' + (a.source || '') }, SOURCE_LABEL[a.source] || a.source || '素材'),
          a.project ? h('span', null, a.project) : (a.group ? h('span', null, a.group) : null),
          h('br'),
          fmtTime(a.createdAt), a.model ? ' · ' + a.model : ''))
    }

    // ---------------- 图片工作台 ----------------

    function Workbench(props) {
      const status = props.status
      const prefs = (status && status.preferences) || {}
      const models = (status && status.models) || []
      const sources = ((status && status.sources) || []).filter((s) => s.enabled !== false)
      const sourceKey = sources.map((s) => s.id + ':' + s.enabled).join('|')
      const modelKey = models.map((m) => m.id).join('|')
      const autoSource = sources.find((s) => s.id === prefs.defaultSourceId) || sources[0] || null
      const autoSourceId = autoSource ? autoSource.id : ''

      const [prompt, setPrompt] = useState('')
      const [negativePrompt, setNegativePrompt] = useState(prefs.negativePrompt || '')
      const [title, setTitle] = useState('')
      const [project, setProject] = useState('')
      const [sourceId, setSourceId] = useState('')
      const [modelId, setModelId] = useState(prefs.defaultModelId || '')
      const [aspect, setAspect] = useState(prefs.aspect || '1:1')
      const [resolution, setResolution] = useState(prefs.resolution || '1K')
      const [count, setCount] = useState(prefs.count || 1)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const [info, setInfo] = useState('')
      const [results, setResults] = useState([])
      const [zoom, setZoom] = useState(null)
      const [projects, setProjects] = useState([])

      useEffect(() => {
        if (!prefs || !models) return
        if (prefs.negativePrompt != null) setNegativePrompt((v) => v === '' ? prefs.negativePrompt : v)
        if (prefs.aspect) setAspect((v) => v === '1:1' ? prefs.aspect : v)
        if (prefs.resolution) setResolution((v) => v === '1K' ? prefs.resolution : v)
        if (prefs.count) setCount((v) => v === 1 ? prefs.count : v)
      }, [status && status.version, models.length])

      useEffect(() => {
        let alive = true
        request('/projects').then((r) => { if (alive) setProjects((r && r.projects) || []) }).catch(() => {})
        return () => { alive = false }
      }, [])

      useEffect(() => {
        if (!sources.length) { setSourceId(''); return }
        if (!sourceId || !sources.some((s) => s.id === sourceId)) {
          const def = sources.find((s) => s.id === prefs.defaultSourceId)
          setSourceId((def || sources[0]).id)
        }
      }, [sourceKey, prefs.defaultSourceId])

      useEffect(() => {
        if (!models.length) { setModelId(''); return }
        if (!modelId || !models.some((m) => m.id === modelId)) {
          const def = models.find((m) => m.id === prefs.defaultModelId)
          setModelId((def || models[0]).id)
        }
      }, [modelKey, prefs.defaultModelId])

      const selectedSource = sources.find((s) => s.id === sourceId) || null
      const pluginSource = Boolean(selectedSource && selectedSource.type === 'plugin')

      const generate = () => {
        if (busy) return
        if (!prompt.trim()) { setError('请先填写提示词'); return }
        if (!status || !status.libraryReady) { setError(status && status.libraryMessage ? status.libraryMessage : '尚未设置母文件夹，请先到「设置」手动填写路径'); return }
        if (!status || !status.configured) { setError('尚未配置可用的生图来源，请先到「设置」添加生图模型 API 或已安装插件的生图工具'); return }
        // 选中自动首选来源时不传 sourceId，让后端按默认来源 + 优先级 + 失败回退工作；
        // 若显式选择其它来源，则锁定该来源（不回退），尊重用户的指定
        const explicitSourceId = sourceId && sourceId !== autoSourceId ? sourceId : ''
        setBusy(true); setError(''); setInfo('')
        request('/generate', {
          method: 'POST',
          body: JSON.stringify({
            prompt: prompt.trim(),
            negativePrompt,
            title: title.trim(),
            project: project || '',
            sourceId: explicitSourceId,
            modelId,
            aspect,
            resolution,
            count: Number(count),
          }),
        }).then((res) => {
          setResults((res.assets || []).concat(results).slice(0, 60))
          setInfo('已生成 ' + res.count + ' 张' + (res.project ? '，存入项目「' + res.project + '」并备份到素材库' : '，存入工作台批次 ' + res.group + ' 并登记到素材库'))
          props.refreshStatus && props.refreshStatus()
        }).catch((e) => {
          setError(e.message + (e.code && e.code !== e.message ? '（' + e.code + '）' : ''))
        }).finally(() => setBusy(false))
      }

      const notConfigured = status && !status.configured
      const libraryBlocked = status && !status.libraryReady

      return h('div', { className: 'dfi-layout' },
        h('div', { className: 'dfi-panel' },
          h('h3', null, '生成设置'),
          libraryBlocked
            ? h('div', { className: 'dfi-notice warn' },
                status.libraryMessage || '尚未设置母文件夹，生成文件需要先指定保存位置。',
                h('button', { className: 'dfi-btn', onClick: () => props.goTab('settings') }, '去设置'))
            : null,
          notConfigured
            ? h('div', { className: 'dfi-notice warn' },
                '还没有可用的生图来源，配置自带模型 API 或添加已安装插件的生图工具后才能出图。',
                h('button', { className: 'dfi-btn', onClick: () => props.goTab('settings') }, '去设置'))
            : null,
          h('div', { className: 'dfi-field' },
            h('label', { className: 'dfi-label' }, h('span', null, '提示词'), h('span', { className: 'dfi-hint' }, '描述主体、构图、材质、光线')),
            h('textarea', {
              className: 'dfi-textarea', value: prompt, placeholder: '例如：极简风台式护眼台灯，圆柱铝质底座，隐藏式光源，柔和漫射光，产品级渲染，浅灰背景，3/4 视角',
              onChange: (e) => setPrompt(e.target.value),
            })),
          h('div', { className: 'dfi-field' },
            h('label', { className: 'dfi-label' }, h('span', null, '负向提示词（不想出现的内容）')),
            h('input', { className: 'dfi-input', value: negativePrompt, placeholder: '例如：高反光镜面、杂乱背景、文字水印', onChange: (e) => setNegativePrompt(e.target.value) })),
          h('div', { className: 'dfi-field' },
            h('label', { className: 'dfi-label' }, h('span', null, '主题 / 标题'), h('span', { className: 'dfi-hint' }, '用于命名工作台批次文件夹')),
            h('input', { className: 'dfi-input', value: title, placeholder: '例如：台灯造型探索', onChange: (e) => setTitle(e.target.value) })),
          h('div', { className: 'dfi-field' },
            h('label', { className: 'dfi-label' }, h('span', null, '归属'), h('span', { className: 'dfi-hint' }, '独立工作台，或归入某个对话项目')),
            h('select', { className: 'dfi-select', value: project, onChange: (e) => setProject(e.target.value) },
              h('option', { value: '' }, '独立工作台（存入 workbench）'),
              projects.map((p) => h('option', { key: p.folder, value: p.name }, '项目：' + p.name + '（' + p.folder + '）')))),
          h('div', { className: 'dfi-field' },
            h('label', { className: 'dfi-label' }, h('span', null, '生图来源'), h('span', { className: 'dfi-hint' }, '自带 API 或已安装插件的生图工具')),
            h('select', { className: 'dfi-select', value: sourceId, onChange: (e) => setSourceId(e.target.value), disabled: !sources.length },
              sources.length
                ? sources.map((s) => h('option', { key: s.id, value: s.id },
                    (s.id === autoSourceId ? '自动 · ' : '仅此来源 · ') +
                    (s.type === 'plugin' ? '插件 · ' : '自带 API · ') + s.label + (s.tool ? '（' + s.tool + '）' : '') + ' · 优先级 ' + s.priority))
                : h('option', { value: '' }, '未配置来源'))),
          h('div', { className: 'dfi-field' },
            h('label', { className: 'dfi-label' }, h('span', null, '生图模型'),
              h('span', { className: 'dfi-hint' }, pluginSource ? '由所选插件自行决定' : '按设置里的优先级排序')),
            h('select', { className: 'dfi-select', value: modelId, onChange: (e) => setModelId(e.target.value), disabled: !models.length || pluginSource },
              models.length
                ? models.map((m) => h('option', { key: m.id, value: m.id }, m.label + (m.model ? '（' + m.model + '）' : '') + ' · 优先级 ' + m.priority))
                : h('option', { value: '' }, '未配置模型'))),
          h('div', { className: 'dfi-row' },
            h('div', { className: 'dfi-field' },
              h('label', { className: 'dfi-label' }, h('span', null, '比例')),
              h('select', { className: 'dfi-select', value: aspect, onChange: (e) => setAspect(e.target.value) },
                (status && status.aspects || ['1:1', '4:3', '3:4', '16:9', '9:16']).map((a) => h('option', { key: a, value: a }, a)))),
            h('div', { className: 'dfi-field' },
              h('label', { className: 'dfi-label' }, h('span', null, '分辨率')),
              h('select', { className: 'dfi-select', value: resolution, onChange: (e) => setResolution(e.target.value) },
                (status && status.resolutions || ['1K', '2K']).map((r) => h('option', { key: r, value: r }, r)))),
            h('div', { className: 'dfi-field' },
              h('label', { className: 'dfi-label' }, h('span', null, '数量')),
              h('select', { className: 'dfi-select', value: String(count), onChange: (e) => setCount(Number(e.target.value)) },
                [1, 2, 3, 4].map((n) => h('option', { key: n, value: String(n) }, n + ' 张'))))),
          error ? h('div', { className: 'dfi-notice err' }, error) : null,
          info ? h('div', { className: 'dfi-notice ok' }, info) : null,
          h('button', { className: 'dfi-btn primary big', disabled: busy, onClick: generate }, busy ? '生成中，请稍候…' : '开始生成')),
        h('div', null,
          h('div', { className: 'dfi-panel', style: { marginBottom: '14px' } },
            h('h3', null, '本次生成结果'),
            results.length
              ? h('div', { className: 'dfi-grid' }, results.map((a) => h(AssetCard, { key: a.id, asset: a, onZoom: setZoom })))
              : h('div', { className: 'dfi-empty' }, '还没有生成结果。填写左侧提示词后点击「开始生成」；生成的文件会存入母文件夹并登记到素材库。'),
            h('div', { className: 'dfi-kv', style: { marginTop: '10px' } },
              '母文件夹：', status && status.libraryReady
                ? h('code', null, status.libraryDir)
                : h('span', null, status ? (status.libraryStatus === 'missing' ? '找不到 ' + status.libraryDir + '（请到「设置」重新指定）' : '未设置（请到「设置」填写路径）') : '（读取中）'))),
          h('div', { className: 'dfi-notice' },
            '对话方式：在会话里选择「造形研究院」Agent 预设并发布项目，就会走 S0–S9 全流程；对话产物保存在当前工作区的项目目录（projects/<项目名>/），生成的图片会复制一份到这个母文件夹的素材库（标记为「对话备份」）。工作区的项目文件夹与母文件夹是两个独立文件夹，因此素材库中会出现与工作区重复的个别文件。')),
        zoom ? h(Lightbox, { asset: zoom, onClose: () => setZoom(null) }) : null)
    }

    // ---------------- 素材库 ----------------

    function Library(props) {
      const [source, setSource] = useState('all')
      const [assets, setAssets] = useState([])
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState('')
      const [zoom, setZoom] = useState(null)
      const [counts, setCounts] = useState(null)
      const [lib, setLib] = useState(null)

      const load = useCallback((src) => {
        setLoading(true); setError('')
        request('/assets?source=' + encodeURIComponent(src)).then((r) => {
          setAssets((r && r.assets) || [])
          setCounts((r && r.counts) || null)
          setLib({ ready: !r || r.libraryReady !== false, message: (r && r.libraryMessage) || '', dir: (r && r.libraryDir) || '' })
        }).catch((e) => setError(e.message)).finally(() => setLoading(false))
      }, [])

      useEffect(() => { load(source) }, [source, props.rev])

      const chips = [['all', '全部'], ['workbench', '工作台'], ['project', '项目'], ['chat', '对话备份']]
      const blocked = lib && !lib.ready
      return h('div', null,
        h('div', { className: 'dfi-chips' },
          chips.map(([k, label]) => h('button', { key: k, className: 'dfi-chip' + (source === k ? ' on' : ''), onClick: () => setSource(k) }, label)),
          h('span', { className: 'dfi-spacer' }),
          h('span', { className: 'dfi-hint' }, counts ? '共 ' + counts.assets + ' 个素材（只读浏览）' : '只读浏览'),
          h('button', { className: 'dfi-btn', onClick: () => load(source), disabled: loading }, loading ? '刷新中…' : '刷新')),
        error ? h('div', { className: 'dfi-notice err' }, error) : null,
        blocked
          ? h('div', { className: 'dfi-notice warn' },
              lib.message || '尚未设置母文件夹，素材库暂不可用。',
              h('button', { className: 'dfi-btn', onClick: () => props.goTab('settings') }, '去设置'))
          : null,
        !blocked && !assets.length && !loading && !error
          ? h('div', { className: 'dfi-empty' },
              '素材库还没有图片。去「图片工作台」生成第一张，或在对话里让 Agent 生图。',
              h('div', { style: { marginTop: '12px' } },
                h('button', { className: 'dfi-btn primary', onClick: () => props.goTab('workbench') }, '去图片工作台')))
          : (blocked ? null : h('div', { className: 'dfi-grid' }, assets.map((a) => h(AssetCard, { key: a.id, asset: a, onZoom: setZoom })))),
        zoom ? h(Lightbox, { asset: zoom, onClose: () => setZoom(null) }) : null)
    }

    // ---------------- 设置 ----------------

    const EMPTY_MODEL = { id: '', label: '', type: 'openai', endpoint: '', apiKeyEnv: '', model: '', timeoutMs: 120000, priority: 1, enabled: true }

    function Settings(props) {
      const [settings, setSettings] = useState(null)
      const [libraryDir, setLibraryDir] = useState('')
      const [workspaceDir, setWorkspaceDir] = useState('')
      const [libInfo, setLibInfo] = useState({ ready: false, status: '', message: '', dir: '' })
      const [imageSources, setImageSources] = useState([])
      const [discovered, setDiscovered] = useState([])
      const [manualTool, setManualTool] = useState('')
      const [fallback, setFallback] = useState(true)
      const [error, setError] = useState('')
      const [saved, setSaved] = useState('')
      const [saving, setSaving] = useState(false)

      useEffect(() => {
        request('/settings').then((r) => {
          setSettings(r.settings)
          setLibraryDir((r && r.settings && r.settings.libraryDir) || r.libraryDir || '')
          setLibInfo({ ready: Boolean(r.libraryReady), status: r.libraryStatus || '', message: r.libraryMessage || '', dir: r.libraryDir || '' })
          setWorkspaceDir(r.workspaceProjectsRoot || '')
          setImageSources(r.imageSources || (r.settings && r.settings.imageSources) || [])
          setDiscovered(r.discoveredTools || [])
          setFallback(r.settings ? r.settings.fallback !== false : true)
        }).catch((e) => setError(e.message))
      }, [props.rev])

      const rescan = () => {
        request('/sources').then((r) => setDiscovered((r && r.discovered) || [])).catch((e) => setError(e.message))
      }

      if (!settings) {
        return h('div', { className: 'dfi-panel' },
          error ? h('div', { className: 'dfi-notice err' }, error) : h('div', { className: 'dfi-hint' }, '正在读取设置…'))
      }

      const prefs = settings.preferences || {}
      const models = settings.imageModels || []

      const setPref = (key, value) => { setSaved(''); setSettings(Object.assign({}, settings, { preferences: Object.assign({}, prefs, { [key]: value }) })) }
      const setModel = (index, patch) => {
        setSaved('')
        const next = models.slice()
        next[index] = Object.assign({}, next[index], patch)
        setSettings(Object.assign({}, settings, { imageModels: next }))
      }
      const addModel = () => {
        setSaved('')
        const next = models.concat([Object.assign({}, EMPTY_MODEL, { priority: models.length + 1, label: '新模型 ' + (models.length + 1) })])
        setSettings(Object.assign({}, settings, { imageModels: next }))
      }
      const removeModel = (index) => {
        setSaved('')
        setSettings(Object.assign({}, settings, { imageModels: models.filter((_, i) => i !== index) }))
      }
      const moveModel = (index, delta) => {
        const target = index + delta
        if (target < 0 || target >= models.length) return
        setSaved('')
        const next = models.slice()
        const tmp = next[index]; next[index] = next[target]; next[target] = tmp
        setSettings(Object.assign({}, settings, { imageModels: next }))
      }

      const setSource = (index, patch) => {
        setSaved('')
        setImageSources((list) => list.map((s, i) => i === index ? Object.assign({}, s, patch) : s))
      }
      const addSource = (spec) => {
        setSaved('')
        setImageSources((list) => list.concat([Object.assign({
          enabled: true, type: 'builtin', label: '造形研究院自带 API', tool: '', plugin: '', modelId: '', timeoutMs: 180000,
        }, spec)]))
      }
      const removeSource = (index) => {
        setSaved('')
        setImageSources((list) => list.filter((_, i) => i !== index))
      }
      const moveSource = (index, delta) => {
        const target = index + delta
        if (target < 0 || target >= imageSources.length) return
        setSaved('')
        setImageSources((list) => {
          const next = list.slice()
          const tmp = next[index]; next[index] = next[target]; next[target] = tmp
          return next
        })
      }
      const addDiscovered = (tool) => {
        if (imageSources.some((s) => s.type === 'plugin' && s.tool === tool.name)) return
        addSource({ type: 'plugin', tool: tool.name, label: tool.label || tool.name, plugin: tool.plugin || '' })
      }
      const addManualTool = () => {
        const name = manualTool.trim()
        if (!name) return
        if (!imageSources.some((s) => s.type === 'plugin' && s.tool === name)) {
          addSource({ type: 'plugin', tool: name, label: name })
        }
        setManualTool('')
      }

      const save = () => {
        setSaving(true); setError(''); setSaved('')
        const payload = {
          libraryDir: libraryDir.trim(),
          preferences: {
            aspect: prefs.aspect, resolution: prefs.resolution, count: Number(prefs.count) || 1,
            negativePrompt: prefs.negativePrompt || '', defaultModelId: prefs.defaultModelId || '',
            defaultSourceId: prefs.defaultSourceId || '',
          },
          imageModels: models.map((m, i) => Object.assign({}, m, { priority: i + 1, timeoutMs: Number(m.timeoutMs) || 120000 })),
          imageSources: imageSources.map((s, i) => Object.assign({}, s, { priority: i + 1, timeoutMs: Number(s.timeoutMs) || 180000 })),
          fallback,
        }
        request('/settings', { method: 'POST', body: JSON.stringify(payload) }).then((r) => {
          setSettings(r.settings)
          setImageSources(r.imageSources || (r.settings && r.settings.imageSources) || [])
          setLibraryDir((r.settings && r.settings.libraryDir) || r.libraryDir || '')
          setLibInfo({ ready: Boolean(r.libraryReady), status: r.libraryStatus || '', message: r.libraryMessage || '', dir: r.libraryDir || '' })
          setSaved(r.libraryReady
            ? '设置已保存，母文件夹与生图来源已生效，工作台与对话中的生图工具立即按新设置工作。'
            : '设置已保存，但母文件夹还不可用：' + (r.libraryMessage || '请检查路径'))
          props.refreshStatus && props.refreshStatus()
        }).catch((e) => setError(e.message + (e.code ? '（' + e.code + '）' : ''))).finally(() => setSaving(false))
      }

      const modelOptions = models.map((m, i) => h('option', { key: (m.id || 'new') + '-' + i, value: m.id || '' }, (m.label || m.model || '未命名模型') + (m.enabled === false ? '（已停用）' : '')))
      const sourceOptions = imageSources.filter((s) => s.id).map((s, i) =>
        h('option', { key: s.id + '-' + i, value: s.id },
          (s.type === 'plugin' ? '插件 · ' : '自带 API · ') + (s.label || s.tool) + (s.enabled === false ? '（已停用）' : '')))

      return h('div', null,
        error ? h('div', { className: 'dfi-notice err' }, error) : null,
        saved ? h('div', { className: 'dfi-notice ok' }, saved) : null,

        h('div', { className: 'dfi-panel', style: { marginBottom: '14px' } },
          h('h3', null, '母文件夹（手动设置）'),
          h('div', { className: 'dfi-field' },
            h('label', { className: 'dfi-label' },
              h('span', null, '保存生成文件的文件夹路径'),
              h('span', { className: 'dfi-hint' }, '只需设置一次，之后一直生效')),
            h('input', {
              className: 'dfi-input', value: libraryDir,
              placeholder: '绝对路径，例如 /root/design-output 或 D:\\design-output',
              onChange: (e) => setLibraryDir(e.target.value),
            })),
          h('div', { className: 'dfi-hint', style: { marginBottom: '8px' } },
            '工作台生成的文件保存在此文件夹（workbench / projects / library 素材库子目录）。插件会自动创建该文件夹；只需设置一次，以后每次启动都使用这里保存的路径，只有找不到该路径时才需要回来重新指定。',
            h('br'),
            '对话模式（造形研究院）的项目产物仍在当前工作区：',
            h('code', null, workspaceDir || '（当前工作区）'),
            '。工作区与母文件夹是两个独立文件夹，对话生图会复制一份到这里的素材库（library/chat/），因此个别文件会重复。'),
          libInfo.ready
            ? h('div', { className: 'dfi-kv' }, '当前状态：', h('span', { style: { color: 'var(--dsw-alias-state-success-primary, #2a9d5c)' } }, '可用'), ' · ', h('code', null, libInfo.dir))
            : h('div', { className: 'dfi-notice warn', style: { marginBottom: 0 } },
                libInfo.message || (libraryDir.trim() ? '保存后生效' : '尚未设置（还没有默认路径，请填写后点击下方「保存设置」）'))),

        h('div', { className: 'dfi-panel', style: { marginBottom: '14px' } },
          h('h3', null, '默认喜好'),
          h('div', { className: 'dfi-row3' },
            h('div', { className: 'dfi-field' },
              h('label', { className: 'dfi-label' }, '默认比例'),
              h('select', { className: 'dfi-select', value: prefs.aspect || '1:1', onChange: (e) => setPref('aspect', e.target.value) },
                ['1:1', '4:3', '3:4', '16:9', '9:16'].map((a) => h('option', { key: a, value: a }, a)))),
            h('div', { className: 'dfi-field' },
              h('label', { className: 'dfi-label' }, '默认分辨率'),
              h('select', { className: 'dfi-select', value: prefs.resolution || '1K', onChange: (e) => setPref('resolution', e.target.value) },
                ['1K', '2K'].map((r) => h('option', { key: r, value: r }, r)))),
            h('div', { className: 'dfi-field' },
              h('label', { className: 'dfi-label' }, '默认数量'),
              h('select', { className: 'dfi-select', value: String(prefs.count || 1), onChange: (e) => setPref('count', Number(e.target.value)) },
                [1, 2, 3, 4].map((n) => h('option', { key: n, value: String(n) }, n + ' 张'))))),
          h('div', { className: 'dfi-field' },
            h('label', { className: 'dfi-label' }, '默认生图来源'),
            h('select', { className: 'dfi-select', value: prefs.defaultSourceId || '', onChange: (e) => setPref('defaultSourceId', e.target.value) },
              h('option', { value: '' }, '自动：按来源优先级最高'),
              sourceOptions)),
          h('div', { className: 'dfi-field' },
            h('label', { className: 'dfi-label' }, '默认生图模型（自带 API 来源使用）'),
            h('select', { className: 'dfi-select', value: prefs.defaultModelId || '', onChange: (e) => setPref('defaultModelId', e.target.value) },
              h('option', { value: '' }, '自动：按优先级最高'),
              modelOptions)),
          h('div', { className: 'dfi-field' },
            h('label', { className: 'dfi-label' }, '默认负向提示词'),
            h('input', { className: 'dfi-input', value: prefs.negativePrompt || '', placeholder: '例如：高反光镜面、杂乱背景、文字水印', onChange: (e) => setPref('negativePrompt', e.target.value) }))),

        h('div', { className: 'dfi-panel', style: { marginBottom: '14px' } },
          h('h3', null, '生图来源与优先级（自带 API / 已安装插件）'),
          h('div', { className: 'dfi-hint', style: { marginBottom: '10px' } },
            '可选择用「造形研究院自带 API」或已安装插件注册的生图工具出图；列表顺序即优先级，对话与工作台共用同一套来源。插件密钥由插件自身管理，这里只保存工具名。'),
          h('div', { className: 'dfi-chips', style: { marginBottom: '8px' } },
            h('span', { className: 'dfi-label' }, '已扫描到 ' + discovered.length + ' 个插件生图工具'),
            h('span', { className: 'dfi-spacer' }),
            h('button', { className: 'dfi-btn', onClick: rescan }, '重新扫描')),
          discovered.length
            ? h('div', { className: 'dfi-chips', style: { marginBottom: '10px' } },
                discovered.map((t) => h('button', {
                  key: t.name, className: 'dfi-chip', title: t.description || t.name,
                  onClick: () => addDiscovered(t),
                }, '+ ' + (t.label || t.name))))
            : h('div', { className: 'dfi-hint', style: { marginBottom: '10px' } },
                '未自动识别到插件生图工具，可在下方手动填写工具名后添加。'),
          h('div', { className: 'dfi-row', style: { marginBottom: '10px', alignItems: 'end' } },
            h('div', { className: 'dfi-field', style: { marginBottom: 0 } },
              h('label', { className: 'dfi-label' }, '手动添加插件工具名'),
              h('input', { className: 'dfi-input', value: manualTool, placeholder: '例如：plugin_image_generate', onChange: (e) => setManualTool(e.target.value) })),
            h('button', { className: 'dfi-btn', onClick: addManualTool, disabled: !manualTool.trim() }, '添加为来源')),
          imageSources.length === 0 ? h('div', { className: 'dfi-empty', style: { padding: '22px' } }, '还没有生图来源，点击下方「新增自带 API」或从上方选择插件工具。') : null,
          imageSources.map((s, i) => h('div', { className: 'dfi-model', key: (s.id || 'src') + '-' + i },
            h('div', { className: 'dfi-model-head' },
              h('span', { className: 'dfi-model-idx' }, '优先级 ' + (i + 1)),
              h('span', { className: 'dfi-hint' }, s.type === 'plugin' ? '插件工具' : '自带 API'),
              h('label', { className: 'dfi-hint', style: { display: 'inline-flex', alignItems: 'center', gap: '5px' } },
                h('input', { type: 'checkbox', checked: s.enabled !== false, onChange: (e) => setSource(i, { enabled: e.target.checked }) }), '启用'),
              h('div', { className: 'dfi-model-actions' },
                h('button', { className: 'dfi-btn', disabled: i === 0, onClick: () => moveSource(i, -1), title: '提高优先级' }, '上移'),
                h('button', { className: 'dfi-btn', disabled: i === imageSources.length - 1, onClick: () => moveSource(i, 1), title: '降低优先级' }, '下移'),
                h('button', { className: 'dfi-btn danger', onClick: () => removeSource(i) }, '删除'))),
            h('div', { className: 'dfi-row' },
              h('div', { className: 'dfi-field' },
                h('label', { className: 'dfi-label' }, '显示名称'),
                h('input', { className: 'dfi-input', value: s.label || '', onChange: (e) => setSource(i, { label: e.target.value }) })),
              s.type === 'plugin'
                ? h('div', { className: 'dfi-field' },
                    h('label', { className: 'dfi-label' }, '插件工具名'),
                    h('input', { className: 'dfi-input', value: s.tool || '', onChange: (e) => setSource(i, { tool: e.target.value }) }))
                : h('div', { className: 'dfi-field' },
                    h('label', { className: 'dfi-label' }, '指定内置模型 id（留空按模型优先级）'),
                    h('input', { className: 'dfi-input', value: s.modelId || '', onChange: (e) => setSource(i, { modelId: e.target.value }) }))))),
          h('div', { style: { display: 'flex', gap: '10px', marginTop: '6px', alignItems: 'center', flexWrap: 'wrap' } },
            h('button', { className: 'dfi-btn', onClick: () => addSource({ type: 'builtin' }) }, '新增自带 API'),
            h('label', { className: 'dfi-hint', style: { display: 'inline-flex', alignItems: 'center', gap: '5px' } },
              h('input', { type: 'checkbox', checked: fallback, onChange: (e) => setFallback(e.target.checked) }), '某个来源失败时自动尝试下一个'),
            h('span', { className: 'dfi-spacer' }),
            h('button', { className: 'dfi-btn primary', onClick: save, disabled: saving }, saving ? '保存中…' : '保存设置'))),

        h('div', { className: 'dfi-panel' },
          h('h3', null, '生图模型 API 与优先级'),
          h('div', { className: 'dfi-hint', style: { marginBottom: '10px' } },
            '列表顺序即优先级：排在上面的先用。密钥只填环境变量名（apiKeyEnv），不在此保存明文。'),
          models.length === 0 ? h('div', { className: 'dfi-empty', style: { padding: '22px' } }, '还没有添加模型，点击下方「新增模型」开始配置。') : null,
          models.map((m, i) => h('div', { className: 'dfi-model', key: (m.id || 'new') + '-' + i },
            h('div', { className: 'dfi-model-head' },
              h('span', { className: 'dfi-model-idx' }, '优先级 ' + (i + 1)),
              h('label', { className: 'dfi-hint', style: { display: 'inline-flex', alignItems: 'center', gap: '5px' } },
                h('input', { type: 'checkbox', checked: m.enabled !== false, onChange: (e) => setModel(i, { enabled: e.target.checked }) }), '启用'),
              h('div', { className: 'dfi-model-actions' },
                h('button', { className: 'dfi-btn', disabled: i === 0, onClick: () => moveModel(i, -1), title: '提高优先级' }, '上移'),
                h('button', { className: 'dfi-btn', disabled: i === models.length - 1, onClick: () => moveModel(i, 1), title: '降低优先级' }, '下移'),
                h('button', { className: 'dfi-btn danger', onClick: () => removeModel(i) }, '删除'))),
            h('div', { className: 'dfi-row' },
              h('div', { className: 'dfi-field' },
                h('label', { className: 'dfi-label' }, '显示名称'),
                h('input', { className: 'dfi-input', value: m.label || '', placeholder: '例如：GPT Image 1', onChange: (e) => setModel(i, { label: e.target.value }) })),
              h('div', { className: 'dfi-field' },
                h('label', { className: 'dfi-label' }, '接口类型'),
                h('select', { className: 'dfi-select', value: m.type || 'openai', onChange: (e) => setModel(i, { type: e.target.value }) },
                  h('option', { value: 'openai' }, 'openai（兼容 /v1/images/generations）'),
                  h('option', { value: 'custom' }, 'custom（自定义 HTTP 服务）')))),
            h('div', { className: 'dfi-row' },
              h('div', { className: 'dfi-field' },
                h('label', { className: 'dfi-label' }, '模型名'),
                h('input', { className: 'dfi-input', value: m.model || '', placeholder: '例如：gpt-image-1', onChange: (e) => setModel(i, { model: e.target.value }) })),
              h('div', { className: 'dfi-field' },
                h('label', { className: 'dfi-label' }, '密钥环境变量名（apiKeyEnv）'),
                h('input', { className: 'dfi-input', value: m.apiKeyEnv || '', placeholder: '例如：OPENAI_API_KEY', onChange: (e) => setModel(i, { apiKeyEnv: e.target.value }) }))),
            h('div', { className: 'dfi-field' },
              h('label', { className: 'dfi-label' }, '接口地址（endpoint）'),
              h('input', { className: 'dfi-input', value: m.endpoint || '', placeholder: 'https://your-service/v1/images/generations', onChange: (e) => setModel(i, { endpoint: e.target.value }) })),
            h('div', { className: 'dfi-row' },
              h('div', { className: 'dfi-field' },
                h('label', { className: 'dfi-label' }, '超时（毫秒）'),
                h('input', { className: 'dfi-input', type: 'number', min: 1000, value: m.timeoutMs || 120000, onChange: (e) => setModel(i, { timeoutMs: Number(e.target.value) }) })),
              h('div', { className: 'dfi-field' },
                h('label', { className: 'dfi-label' }, '模型 id（可选）'),
                h('input', { className: 'dfi-input', value: m.id || '', placeholder: '留空自动生成', onChange: (e) => setModel(i, { id: e.target.value }) }))))),
          h('div', { style: { display: 'flex', gap: '10px', marginTop: '6px', alignItems: 'center', flexWrap: 'wrap' } },
            h('button', { className: 'dfi-btn', onClick: addModel }, '新增模型'),
            h('span', { className: 'dfi-spacer' }),
            h('button', { className: 'dfi-btn primary', onClick: save, disabled: saving }, saving ? '保存中…' : '保存设置'))))
    }

    // ---------------- 主面板 ----------------

    function App(props) {
      const [tab, setTab] = useState('workbench')
      const [status, setStatus] = useState(null)
      const [statusErr, setStatusErr] = useState('')
      const [rev, setRev] = useState(0)

      const refreshStatus = useCallback(() => {
        request('/status').then((s) => { setStatus(s); setStatusErr('') }).catch((e) => setStatusErr(e.message))
      }, [])

      useEffect(() => { refreshStatus() }, [refreshStatus])

      const goTab = (next) => {
        setTab(next)
        if (next === 'library' || next === 'settings') setRev((n) => n + 1)
        if (next === 'workbench') refreshStatus()
      }

      const layout = props.getLayout ? props.getLayout() : null
      const backToChat = () => {
        try { if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(null) } catch (e) { /* 宿主版本差异忽略 */ }
      }
      const libLabel = !status ? ''
        : status.libraryReady ? '母文件夹：' + status.libraryDir
        : status.libraryStatus === 'missing' ? '母文件夹找不到' : '未设置母文件夹'

      return h('div', { className: 'dfi-root' },
        h('div', { className: 'dfi-head' },
          h('div', { className: 'dfi-brand' },
            h('span', { className: 'dfi-logo' }, h(Logo, { size: 18 })),
            h('div', null,
              h('h1', { className: 'dfi-title' }, '造形研究院 · 工作台'),
              h('div', { className: 'dfi-sub' }, status ? ('v' + status.version + ' · ' + libLabel + ' · 素材 ' + (status.counts ? status.counts.assets : 0) + ' 个') : '正在连接工作台服务…'))),
          h('span', { className: 'dfi-spacer' }),
          h('div', { className: 'dfi-tabs' },
            [['workbench', '图片工作台'], ['library', '素材库'], ['settings', '设置']].map(([k, label]) =>
              h('button', { key: k, className: 'dfi-tab' + (tab === k ? ' on' : ''), onClick: () => goTab(k) }, label))),
          layout ? h('button', { className: 'dfi-btn', onClick: backToChat }, '回到对话') : null),
        statusErr ? h('div', { className: 'dfi-notice err' }, statusErr + '（若刚安装或重启，请刷新一次页面）') : null,
        status && !status.libraryReady && tab !== 'settings'
          ? h('div', { className: 'dfi-notice warn' },
              status.libraryMessage || '尚未设置母文件夹，请先到「设置」手动填写路径。',
              h('button', { className: 'dfi-btn', onClick: () => goTab('settings') }, '去设置'))
          : null,
        tab === 'workbench' ? h(Workbench, { status, refreshStatus, goTab }) : null,
        tab === 'library' ? h(Library, { goTab, rev }) : null,
        tab === 'settings' ? h(Settings, { rev, refreshStatus }) : null)
    }

    function MainPanel() {
      return h(App, { getLayout: () => currentLayout })
    }

    function SidebarIcon(owner) {
      return h(Logo, { size: (owner && owner.size) || 16 })
    }

    function SettingsSection() {
      return h('div', { className: 'dfi-root' }, h(Settings, {}))
    }

    let currentLayout = null
    const inject = ['slots']

    function apply(ctx) {
      ensureCss()
      if (typeof ctx.inject === 'function') {
        ctx.inject(['layout'], (scoped) => { currentLayout = scoped && scoped.layout ? scoped.layout : currentLayout })
      }
      const slots = ctx.slots
      if (!slots || typeof slots.register !== 'function') return

      const offs = []
      const add = (slotName, spec, component) => {
        const register = () => slots.register(spec, component)
        const off = typeof slots.inject === 'function' ? slots.inject(slotName, register) : register()
        if (typeof off === 'function') offs.push(off)
      }
      add('main', { name: 'main', key: PANEL_ID }, MainPanel)
      add('sidebar.panellist', { name: 'sidebar.panellist', id: PANEL_ID, order: 2, label: () => '造形研究院' }, SidebarIcon)
      add('settings.section', { name: 'settings.section', id: PANEL_ID, order: 27, label: () => '造形研究院' }, SettingsSection)

      return () => {
        for (const off of offs) { try { off() } catch (e) { /* ignore */ } }
      }
    }

    exports.apply = apply
    exports.inject = inject
    exports.App = App
    exports.PANEL_ID = PANEL_ID
    return module.exports
  },
})
