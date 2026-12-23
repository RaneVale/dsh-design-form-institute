# 更新日志

本插件使用独立的 SemVer 版本号（`package.json` 的 `version`），**与 DSH 运行时版本不对应、不绑定**。

## 版本与 DSH 兼容性策略

| 字段 | 作用 | 本插件取值 |
|---|---|---|
| `version` | 插件自身发布版本，用于升级、tarball 文件名与 GitHub Release/tag | `1.0.0` |
| `engines.dsh` | 声明支持的 DSH 运行时 SemVer 范围；不满足时安装/启动拒绝或跳过整层 | `>=0.2.2-rc.1`（0.2.2 及以上，无上限） |
| `peerDependencies["@deepseek-ai/dsh*"]` | 未声明 `engines.dsh` 时才由 DSH 逐项校验；此处不重复约束 | **不声明** |
| `engines.node` | Node.js 最低版本 | `>=18` |

**版本策略：按最新版 DSH 规范设计，运行时兼容 `0.2.2` 及以上全部版本。** 下限写 `>=0.2.2-rc.1` 是为了包含 `0.2.2` 的预发布版（SemVer 中 `0.2.2-rc.1 < 0.2.2`；本机 DSH runtime 即 `0.2.2-rc.1`）。`npm run check` 与 `tests/compatibility.test.js` 会以兼容性矩阵持续校验该下限与无上限策略。

每次迭代只使用 `0.2.2` 已提供的稳定核心服务，不 import `@deepseek-ai/dsh*` 内部实现；若使用新版本能力必须提供降级分支。确实需要放弃 `0.2.2` 时才提高下限，并以主版本升级记录于此。

---

## 1.0.0

- 按《产品设计全流程插件 — 开发要求文档 v1.1》实现 S0–S9 全流程、门 A/B/C、双门盲评、自动返工与定稿归档。
- 16 个 `pd_*` 确定性工具、11 个 `SKILL.md`、4 段工作流脚本、8 个子代理角色、12 个 JSON Schema。
- 纯 ESM JavaScript、零构建步骤、零第三方运行时依赖，支持 `dsh plugin add github:...` 直接安装。
- `package.json` / 系统提示词首行显示插件版本 `1.0.0`。
