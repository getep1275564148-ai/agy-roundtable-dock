# Changelog

All notable changes to `agy-roundtable-dock` are documented in this file.

## [0.6.1] - 2026-12-21

### Fixed
- **裸 `[Blocker]` / 加粗 `**[Blocker]**` 漏计（`src/verdict-gate.mjs`）**：将列表符号前缀改为可选，兼容无列表符及加粗行首标签，仍排除正文提及与代码块内伪标签。
- **红队 Markdown 表格 `| Blocker |` 解析（`src/verdict-gate.mjs`、`src/prompt-profiles.mjs`）**：新增 `parseTableFinding()` 解析表格严重度列，并在 `p2_red_team` 预设提示词明确要求仅填 `[Blocker]/[Concern]/[Suggestion]`。
- **首轮 `roundNumber` 误传累计消息数（`src/mcp-handlers.mjs`）**：改为按实际外部对话历史 `Math.floor(maxPrevHistoryLen / 2) + 1` 计算辩论轮次（`resetHistory: true` 恒为 `1`），防止首轮盲审被提前短路。
- **`NaN / Infinity` 绕过轮次门控（`src/verdict-gate.mjs`）**：`evaluateRoundVerdicts` 与 `validateApprovalNote` 统一增加 `!Number.isInteger(Number(roundNumber))` 检查。
- **未闭合代码围栏伪造终结符/漏洞（`src/verdict-gate.mjs`）**：`FENCED_BLOCK_RE` 扩展匹配未闭合围栏直至文末（fail-closed）。
- **特殊空白注入绕过与 `Proxy-Authorization` 剥离（`src/prompt-profiles.mjs`、`src/url-guard.mjs`）**：拦截零宽字符、规范化 NBSP 与中文间空白后再校验 `FORBIDDEN_MARKERS`；跨源重定向剥离列表补齐 `Proxy-Authorization`。

### Tests & Notes
- 新增裸/加粗/表格 `[Blocker]`、未闭合围栏、`NaN` 轮次、NBSP 注入与 `Proxy-Authorization` 回归断言；通过 7/7 独立猴子 fuzz 测试、`npm test` 与 `npm run test:dsh`（10/10）。
- **说明**：DSH 版本正在开发中（`adapters/dsh/`），后续将持续同步核心策略能力。

## [0.6.0] - 2026-12-21

### Added
- **4 套差异化任务模式与自定义策略系统（`src/prompt-profiles.mjs`）**：
  - 内置 4 套冻结预设：`盲审决策（选型拍板）`、`红队拆解（上线审风险）`、`事实核验（查文档与报错）`、`分维并行（复杂架构调研）`（已移除 `（默认）` 后缀，均附中文/英文悬浮说明）。
  - 5 项自动保存辩论开关：`匿名互辩`、`角色/维度分工`（关闭 / 自动池 / 自定义 1–8 项，含超额跨维补盲与防隧道视野条款）、`交叉讨论`（按需 / 强制 1 轮 / 关闭）、`定向补充`、`主模型参与`；偏离预设自动切换为「自定义」并记住 `lastCustomSnapshot`。
  - **单文本框手动保存提示词编辑器**：运行期始终强制包裹代码级首尾硬锁（UI 不渲染只读硬锁区）；保存时硬拒绝控制符、`{{}}` 二次插值及伪造系统/判定标记，运行期附带不动点剥离兜底；支持单模式恢复默认与全部初始化（写入 `.prev.json` 备份，文件损坏自动留存 `.corrupt.json` 并回落出厂）。
- **双端右上角 `⚙` 设置抽屉与交互升级（`src/panel-profiles-ui.mjs`、`sidecars/dock/overlay-profiles.mjs`）**：
  - 浮窗（`#d-cfg`）与侧栏（`#prof-toggle-btn`）右上角统一提供 `⚙` 设置按钮（支持 `Escape` 收起）；
  - 4 套任务模式由原生 `<select>` 升级为 **2×2 卡片按钮 + 悬浮特点弹窗**，避免系统下拉无法展示说明；
  - 5 项开关旁常驻 `i` 风险提示图标（安全态低对比中性、风险态琥珀黄），悬浮仅说明对应开启/关闭导致的后果；移除重复的原生 `title` 白色系统提示框；
  - 「推荐 X–Y 席」徽标移至「参会席位」右侧（收起设置面板也实时同步）；
  - 顶栏锁定单行（`flex-wrap: nowrap`，精简 `Lite / Std / Full` 与 `Sleep · 0`），实现 **`中 ↔ EN` 零高度跳动**。
- **SSE 流式聚合（`src/sse-aggregate.mjs`）与 DSH 适配器套件（`adapters/dsh/`）**：
  - `src/external-client.mjs` 接入零依赖 SSE 流聚合器（处理 UTF-8 分片、心跳、CRLF/LF、`[DONE]`、截断检测及 HTTP 400 自动回退）；
  - 新增 `adapters/dsh/`（12 文件，`npm run test:dsh` 10/10 通过），提供敏感文件拦截、动态反引号围栏 `fenceFor`、版本绑定审批协议与独立 MCP 入口。
- **安全加固与 CI 扩展**：
  - `sidecars/dock/cdp-client.mjs` 收窄 `target.url` 白名单至 `vscode-webview:` / `vscode-file:` 与回环 HTTP/HTTPS（移除 `file:`、`app:`、`electron:`），新增 `/json/version` 浏览器标识校验与 `1 MB` 响应上限；
  - 新增独立 `src/url-guard.mjs`（非回环强制 HTTPS、精确回环主机匹配、禁 `userinfo`、跨源重定向剥离 `Authorization`）；
  - `engines.node` 升至 `>= 20.0.0`；CI 矩阵补齐 `macos-latest / Node 22` 与 `node --check` 语法门禁；新增 GitHub 原生 `.github/workflows/codeql.yml`（`security-extended`）；更新 `SECURITY.md`。

### Fixed
- **底栏圆桌胶囊左右横跳修复**：不再向 `.agy-composer-footer` DOM 内插节点，改由 `findFastAnchorRect(box)` 精准读取右下角「极速」等模式按钮左边缘，以 `position: fixed` 固定贴齐其左侧 `8px` 并垂直居中（含中文正则边界修复与瞬态保持原位防抖）。

### Docs
- 全面重写 `README.md` 与 `README_EN.md`，补充项目核心定位（利用被忽视的稀缺 Claude 额度做高性价比思考审查）、实测数据与工程指标、4 套任务模式与 5 项开关详解及 DSH 适配器说明。

## [0.5.0] - 2026-12-19

### Added
- **E1 中英双语界面（`src/ui-i18n.mjs`）**：新增零依赖单点真相词典（`zh-CN` / `en-US` 键集 1:1 对齐）及 `UI_I18N_RUNTIME_JS`；浮窗（`#d-lang`）与侧栏（`#lang-toggle-btn`）均支持 **0-token 一键切换 `EN / 中`** 并双端同步持久化至 `uiLocale`（老 `state.json` 缺省回落 `zh-CN`，非法值拒绝并校验 Schema 枚举）。
- **E2 无障碍与键盘操作（A11y）**：为浮窗抽屉与侧栏补齐 `:focus-visible` 焦点环、`role="dialog"` / `role="group"`、`aria-pressed` / `aria-expanded` / `aria-controls` / `aria-label` 语义；新增分层 `Escape` 关闭（导入框 → 供应商表单 → 展开托盘 → 关闭抽屉）、`Tab / Shift+Tab` 焦点陷阱与关闭后焦点回弹。
- **E3 可选 `[Blocker]` 轻量交叉复核（`src/blocker-crosscheck.mjs`）**：默认关闭（`blockerCrossCheck: false`），`≥ 3` 席位时剥离代码块并仅抽取行首 `[Blocker]` 条目，匿名化为 `Seat-A/B/C` 生成轻量交叉复核提示词，接入 `council_panel` 与 `call_external`。
- **E4 推理模型兼容性与 MiniMax 预设**：扩展 `REASONING_MODEL_RE` 覆盖 `kimi-k2.5` / `kimi-k3*` / `minimax-m*` / `glm-z1` / `qwq`；新增内置 **MiniMax** 预设（默认 `https://api.minimaxi.com/v1`，内置预设共 **16** 家）并更新 Moonshot 预设含 `kimi-k3.1-pro`；OpenAI 兼容请求遇 HTTP 400 `temperature` 错误自动剥离重试（与 `reasoning_effort` 合计最多 2 次）；空内容提示同步检查 `message.reasoning`；`provider-probe.mjs` 复用 `external-client.mjs` URL 构造与推理检测并上报 `reasoningModel`。

### Fixed
- **外部 API 填 Key 自动拉取与事后切换思考强度**：输入 API Key（长度 `>= 12` 且 Base URL 合法）防抖 700ms 自动触发 `/models` 拉取（按 `proto|url|key` 去重）；拉取成功不再把过时默认 `modelId` 混入列表，若旧默认不在范围内则自动切至首个可用模型；`switchExternalModel` 支持单独更新 `effort` / `modelId` 或同时更新，双端已添加的外部席位展开托盘均新增 **`默认 / Low / Med / High`** 思考强度切换条与徽标后缀。

### Tests
- `test/run-tests.mjs` 覆盖 E3 交叉复核、E2 静态 ARIA 与键盘逻辑、E4 24 正例 / 17 负例正则与 HTTP 400 `temperature` 降级、E1 键集 1:1 对齐与 Schema/持久化回落回归，全部零依赖通过（`src/`、`sidecars/dock/`、`scripts/` 全部保持 `< 600` 行）。

## [0.4.0] - 2026-12-19

### Added
- **S0 UI 模块拆分**：新增 `src/panel-render.mjs` 与 `sidecars/dock/overlay-helpers.mjs`，将 `panel-html.mjs`（586 → 434 行）与 `overlay-script.mjs`（582 → 520 行）大幅瘦身，为后续功能留出充裕空间。
- **S1 结构化判定门卫（`src/verdict-gate.mjs`）**：剥离代码块后校验严格末行 `[VERDICT: PASS]`（`[CONSENSUS]` 别名）/ `[NEED_USER_DECISION]` / `[NEED_INFO]`；第 2 轮起无未关 `[Blocker]` 才允许短路（缺省 fail-closed）；`[Blocker]` 与跨席位永不去重，仅同席位重复 `[Concern]` 折叠计数；已接入 `call_external` 返回摘要与 `structuredContent.verdict`。
- **S2 手动单家推理兼容探针（`src/provider-probe.mjs`）**：发送 `max_tokens: 64` + SSE + `stream_options.include_usage` 探测请求，HTTP 400 自动回退去掉 `stream_options` 与 `reasoning_effort`（最多 3 次），记录 `TTFT` / `TTFC` / SSE / 推理字段 / `reasoning_tokens` / `effort` 状态；已在 MCP（`action: "probe"`）、Dock sidecar 与双端 UI 表单增加「探针」按钮。
- **S3 零复述同意校验（`validateApprovalNote`）**：校验 `{ agreed: true, rev, checked }`，首轮与存在未关 `[Blocker]` 时拒绝放行。
- **测试覆盖**：新增 `verdict-gate`（代码块防伪造、首轮禁短路、Blocker/跨席不去重、同席位折叠、零复述校验）与 `provider-probe` Mock SSE + 3 次 400 回退全链路测试。

## [0.3.2] - 2026-12-19

### Fixed
- **统一跨进程持久化事务**：新增共享锁模块 `src/file-lock.mjs`，移除 `state-io.mjs` 分裂的 `persistAsync` 与不可达的假 CAS 循环；将 `state-store.mjs` 全部写操作、`secret-store.mjs` 与 `provider-presets.mjs` 统一收口到原子 `mkdir` 文件锁 + 锁内重读-修改-写事务。
- **版本号单点真相**：`src/mcp-server.mjs` 的 `SERVER_INFO.version` 改为动态读取 `plugin.json`，侧栏 `appInfo.version` 同步为 `0.3.2`。
- **Node 18–21 静默失活修复**：`scripts/install.mjs` 优先选择系统 Node `>= 22`（或 Antigravity 内核 `v24`）以保证悬浮 Dock 的 `globalThis.WebSocket` 可用，仅在均缺失时回退 Node 18–21 并输出明确警告。
- **外部模型兼容性**：`REASONING_MODEL_RE` 支持 `openai/o3-mini` 等带供应商前缀模型；OpenAI 兼容网关遇 `reasoning_effort` HTTP 400 时自动去掉该字段重试一次。
- **安全与边界收紧**：
  - `secret-store.mjs` 停止写入明文 `secrets.json.bak` 副本；`maskSecret` 收紧为仅显示末 4 位（`••••abcd`）；
  - 侧栏与悬浮 Dock 保存 API Key 成功后立即清空密码输入框；
  - `cdp-client.mjs` 新增 `target.url` 来源白名单（Antigravity/Electron 协议或回环 HTTP/HTTPS）；
  - `council_panel` 按 Schema 校验并拒绝未声明参数，移除 `import_plugin` 中未声明的 `args.json` 回退。
- **真实回归测试增强**：新增真实双进程并发竞争测试（`state.json` 与 `secrets.json`）、`>2 MB` 流式响应截断测试、版本一致校验、`openai/o3-mini` 与 `reasoning_effort` 400 回退测试、CDP 外站 URL 拒绝测试及未声明参数拒绝测试。

### Changed
- 如实修正 `README.md`、`README_EN.md`、`SECURITY.md` 中关于锁语义、协议级纯思考约束与本地历史保留/清除策略的表述。

## [0.3.1] - 2026-12-19

### Added
- `package.json`（零依赖元数据、`engines.node >= 18` 与 `npm test` / `npm run plugin:*` 入口）。
- GitHub Actions CI 工作流（`.github/workflows/ci.yml`）：覆盖 `ubuntu-latest`（Node 20 / 22）与 `windows-latest`（Node 22），已随 `workflow` 权限补齐正式推送启用。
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
