/**
 * 零依赖 SemVer 比较，仅用于发布前自检与兼容性矩阵验证。
 * 遵循 SemVer 2.0.0：同核心版本下，正式版 > 预发布版；预发布按标识符逐段比较。
 */
function parse(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(v ?? ''))
  if (!m) throw new Error(`非法 SemVer: ${v}`)
  return {
    core: [Number(m[1]), Number(m[2]), Number(m[3])],
    pre: m[4] ? m[4].split('.') : [],
  }
}

export function compareSemver(a, b) {
  const x = parse(a)
  const y = parse(b)
  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i] - y.core[i]
  if (!x.pre.length && !y.pre.length) return 0
  if (!x.pre.length) return 1
  if (!y.pre.length) return -1
  const n = Math.max(x.pre.length, y.pre.length)
  for (let i = 0; i < n; i++) {
    const l = x.pre[i]
    const r = y.pre[i]
    if (l === undefined) return -1
    if (r === undefined) return 1
    if (l === r) continue
    const ln = /^\d+$/.test(l)
    const rn = /^\d+$/.test(r)
    if (ln && rn) return Number(l) - Number(r)
    if (ln) return -1
    if (rn) return 1
    return l < r ? -1 : 1
  }
  return 0
}

/** 校验 ">=floor" 形式的范围并判断版本是否满足 */
export function satisfiesMin(version, range) {
  const m = /^>=(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/.exec(String(range ?? ''))
  if (!m) throw new Error(`仅支持 ">=floor" 形式: ${range}`)
  return compareSemver(version, m[1]) >= 0
}
