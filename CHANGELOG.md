# Changelog

All notable changes to `agy-roundtable-dock` are documented in this file.

## [0.3.1] - 2026-12-19

### Added
- `package.json`（零依赖元数据、`engines.node >= 18` 与 `npm test` / `npm run plugin:*` 入口）。
- GitHub Actions CI 工作流模板（`.github/workflows/ci.yml`）：覆盖 `ubuntu-latest`（Node 20 / 22）与 `windows-latest`（Node 22）（待补齐 OAuth `workflow` scope 或通过网页端上传生效）。
- `SECURITY.md`：明确威胁模型、CDP 回环注入边界、JSON 导入约束与 Windows / POSIX 文件权限差异。
- `CONTRIBUTING.md`、`CHANGELOG.md` 与 GitHub Issue 模板（Bug / Feature）。
- `test/run-tests.mjs` 新增回归测试：校验推理模型发送 `max_tokens: 8192` 且省略 `temperature`，非推理模型发送 `max_tokens: 2048` 与 `temperature: 0.4`；校验 `dist/mcp-server.mjs` 始终为指向 `../src/mcp-server.mjs` 的薄入口；扩展无 BOM 文件检查覆盖新增文档与 `package.json`。

### Changed
- 更新 `plugin.json` 版本号至 `0.3.1`。
- 修订 `README.md` 与 `README_EN.md`：
  - 如实说明 `secrets.json` 在 POSIX（`0600`）与 Windows（用户目录 ACL）下的实际保护机制；
  - 明确 Node 版本要求（核心 MCP `>= 18`，悬浮 Dock CDP sidecar 依赖内置 `WebSocket` 需 `Node >= 22`，默认回退 Antigravity 内核已满足）；
  - 说明 `dist/mcp-server.mjs` 与 `install.ps1`/`install.sh` 均为薄包装层，不存在双份逻辑漂移；
  - 补充命名历史说明、注入降级行为、i18n 与可访问性现状，以及脱敏的 `blind_first` 协议交互示例。

## [0.3.0] - 2026-12-19

### Added
- 首个公开版本 `agy-roundtable-dock`（显示名：**圆桌顾问**，内部插件 ID 兼容保留 `agy-council`）。
- 输入框底栏悬浮 Shadow DOM 胶囊 + SEP-1865 右侧辅助栏双端共享状态。
- 关闭 / 询问 / 自动三档开关与自动多轮 / 手动逐轮两种推进节奏。
- 四栏硬模板 `blind_first`、`red_team` 挑刺模式、`1800 / 3000` 字简报锁、跨议题重开提示、24h 原生 Claude 模型列表缓存。
- 15 个内置外部 API 供应商预设、`/models` 自动拉取与 JSON 纯数据插件导入。
- 原子 `mkdir` 锁目录 + 单调 `rev` CAS 持久化 + `.bak` 兜底 + 2 MB 响应上限 + 报错截断脱敏。
- 跨平台零依赖测试套件 `test/run-tests.mjs` 与诊断日志 `dock-diag.log`。

### Changed
- `cf0462c`：将面向用户的相关隔离文案统一调整为「外部提示词隔离」。

### Fixed
- `f555e1c`：推理模型 `max_tokens` 由 `2048` 提升至 `8192`，解决长回复时思考 token 耗尽额度导致正文为空的问题。
