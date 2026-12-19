# ✦ agy-roundtable-dock（圆桌顾问）

**面向 Google Antigravity 2.0 的零依赖多模型圆桌顾问插件 · 悬浮底栏 Dock + 右侧边栏双端会诊室**

**简体中文** · **[English Documentation (README_EN.md) →](README_EN.md)**

[![Version: v0.4.0](https://img.shields.io/badge/version-v0.4.0-60a5fa.svg)](CHANGELOG.md)
[![CI](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/ci.yml/badge.svg)](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/ci.yml)
[![Zero Dependencies](https://img.shields.io/badge/runtime-Zero--Dependency%20Node%20ESM-34d399.svg)](#目录结构与测试)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-94a3b8.svg)](#一键安装)
[![License: MIT](https://img.shields.io/badge/license-MIT-slate.svg)](LICENSE)

> 在主会话不切换模型、不反复搬运上下文的前提下，按需唤起**完全空白、零工具权限**的原生 Claude 顾问与外部 API 多模型（如 DeepSeek、Kimi、OpenRouter、Ollama 等）并发盲审与收敛互辩，最终直接输出共识方案与盲区清单。

*命名与兼容性说明：GitHub 仓库名为 **`agy-roundtable-dock`**，插件内部 ID 保持为 `agy-council`，用于兼容既有 `plugin_data/agy-council/` 数据目录、规则镜像与 MCP 服务注册名，避免破坏性迁移。*

---

## 界面预览（真实插件 UI 代码 · 脱敏演示数据）

> 以下三张图片直接由本仓库真实源码（`buildOverlayRuntimeCode()` 与 `renderPanelHtml()`）在无头 Chromium 中以脱敏演示状态渲染截取，不含任何个人工作区、真实密钥或会话记录。

| 底栏胶囊 + 悬浮抽屉（标准模式） | 悬浮抽屉（完整模式 + 圆桌流） | 右侧边栏（SEP-1865 MCP App） |
| :---: | :---: | :---: |
| ![悬浮抽屉标准模式](assets/demo-dock-standard.png) | ![悬浮抽屉完整模式](assets/demo-dock-detailed.png) | ![SEP-1865 侧栏面板](assets/demo-side-pane.png) |

---

## 核心亮点与特色

### 1. 双端可视化呼出（底栏悬浮胶囊 + 右侧辅助栏）
- **输入框底栏悬浮 Dock（推荐）**：通过本地回环 CDP 在主会话输入框底栏渲染 `✦ 圆桌 · 自动` 胶囊按钮，点击就地展开**可拖拽、位置记忆、平滑手风琴动画**的悬浮会诊抽屉；支持**极简 / 标准 / 完整**三档界面密度。
- **右侧边栏 / 左侧全局入口**：完整实现 SEP-1865 MCP App 协议，在辅助栏和全局导航中与浮窗实时同步同一份状态。
- **分体胶囊交互**：每个模型席位按钮左侧一键开启/关闭参会，右侧就地展开思考强度（`Low / Medium / High`）或外部模型快速切换托盘。

### 2. 三档全局开关 + 两种推进节奏（0 token 秒切）
- **关闭（`off`）**：全程静默，0 外部/Claude 消耗，日常对话零额外延迟。
- **询问（`guided`，初次默认）**：命中高杠杆节点（新方案构思 / 架构选型 / 多文件改造前规划 / 疑难排查）先展示精简简报等你点头。
- **自动（`auto`）**：自动并发拉起所选参会席位讨论并收敛至共识。
- **推进模式**：支持 **自动多轮（辩至共识，默认上限 6 轮）** 与 **手动逐轮（逐轮拍板、可随时插话纠偏或一键收口）**。

### 3. 去偏盲构与额度保护机制
- **先盲构四栏硬模板（`blind_first`）**：强制校验 `[目标]` / `[硬约束]` / `[实测事实]` / `[待解问题]` 四个分段（缺栏提示补齐，不丢弃内容），首轮隐去主模型预设思路。
- **红队挑刺模式（`red_team`）**：针对已有方案或故障排查，严格拆分客观事实与待审假设。
- **协议级纯思考与反向点单补料**：通过 `SKILL.md` 与内置提示词约定顾问仅做思考、不扫仓库或执行命令（信息不足时输出 `[NEED_INFO]` 由主模型摘要补料）。*注：当前属于提示词/协议约束，尚未引入独立工具权限沙箱。*
- **省额度组合护栏**：
  - `1800 / 3000` 字简报上限两档快捷切换；
  - 跨议题或累计轮次偏长时自动弹出「重开空白顾问」提醒（可忽略，绝不强清）；
  - 24 小时原生 Claude 模型列表缓存，减少启动前置往返；
  - **结构化判定门卫（`src/verdict-gate.mjs`）**：剥离代码块后仅认严格末行 `[VERDICT: PASS]` / `[CONSENSUS]` / `[NEED_USER_DECISION]` / `[NEED_INFO]`；第 2 轮起无未关 `[Blocker]` 才允许提前短路（缺省 fail-closed 为 `REVISE`）；**`[Blocker]` 与跨席位永不去重**，仅同席位内重复 `[Concern]` 折叠计数。
  - **一键轻量推理探针（`src/provider-probe.mjs`）**：在浮窗与侧栏的外部模型表单点击「探针」，发送 `max_tokens: 64` + SSE + `stream_options.include_usage` 探测请求（400 自动依次回退去掉 `stream_options`、`reasoning_effort`，最多 3 次），如实上报 `TTFT`、`TTFC`、SSE 支持、推理字段、`reasoning_tokens` 及 `effort` 是否被拒绝（「未拒绝」）。
  - **可选零复述同意校验（`validateApprovalNote`）**：绑定版本号 `rev` 与已核实边界 `checked`，首轮或存在未关 `[Blocker]` 时自动禁用。
  - 外部 API 默认附加 `<= 500` 字精炼输出约束，推理模型（如 `deepseek-flash` / `reasoner` / `thinking`）自动省略不兼容的 `temperature` 参数。

### 4. 丰富的外部 API 供应商生态
- 内置 **15 个常用供应商预设**：DeepSeek、Kimi / Moonshot、OpenCode、OpenRouter、SiliconFlow 硅基流动、智谱 GLM、通义千问 DashScope、火山方舟 Doubao、xAI Grok、Groq、Ollama 本地、OpenAI、Anthropic、Google Gemini、自定义。
- 支持 **JSON 插件导入**（对象 / 数组 / `{ providers: [...] }`），一键扩展供应商列表。
- 支持 **`/models` 自动拉取** 并持久化到模型下拉列表与胶囊快切托盘。
- 严格校对真实可用原生 Claude 模型列表，遇不可用或额度耗尽立即停手报错，绝不拿其他模型冒充。

### 5. 本地安全与双进程一致性
- **密钥隔离存储**：所有 API Key 仅保存在本机 `<dataDir>/secrets.json`（不保留明文 `.bak` 副本），永不写入 `state.json`、永不下发到 UI 或模型上下文（仅展示末 4 位掩码 `••••abcd`；保存成功后自动清空密码输入框）。在 macOS / Linux 上设置 `0600` 文件权限；在 **Windows** 上依赖当前用户目录 ACL 隔离（`fs.chmod` 在 Win32 上近似 no-op，完整威胁模型见 [SECURITY.md](SECURITY.md)）。
- **报错与响应防护**：Gemini 拉取模型改用 `x-goog-api-key` 请求头；响应体 `2 MB` 上限流式读取；错误回显先截断再正则脱敏 `Bearer` / `sk-` / `AIza` / `?key=`；OpenAI 兼容推理端点遇 `reasoning_effort` HTTP 400 自动回退重试一次。
- **跨进程写安全**：`state.json`、`secrets.json` 与 `provider-plugins.json` 共享同一套原子 `mkdir` 文件锁 + 锁内重读-修改-写事务 + 单调 `rev` 计数器 + Windows `EPERM/EBUSY/EACCES` 退避重试（仅 `state.json` 额外保留 `.bak` 读取兜底）。
- **渲染安全**：CDP 仅连接回环地址（`127.0.0.1 / localhost / ::1`）并校验页面 `target.url` 来源白名单（Antigravity/Electron 协议或回环 HTTP），动态内容统一 HTML 转义，MCP App 消息校验 `event.source`。
- **单点真相架构**：`dist/mcp-server.mjs` 仅是 14 行薄入口（直接导入 `../src/mcp-server.mjs`，无构建漂移）；`install.ps1` 与 `install.sh` 仅负责定位 Node / Antigravity 运行时并透传参数给 `scripts/install.mjs`。

---

## 工作流程

```mermaid
flowchart LR
    U["主会话任务 / 点击底栏胶囊"] --> G{"三档开关检查"}
    G -- "off" --> S["静默跳过（0 消耗）"]
    G -- "guided / auto" --> B["生成简报（1800/3000 锁 + 四栏校验）"]
    B --> P["并发调用（严格隔离上下文）"]
    P --> N["原生 Claude 席位（零工具）"]
    P --> E["外部 API 席位（<=500字精炼）"]
    N --> R{"达成共识或需拍板?"}
    E --> R
    R -- "仍有分歧" --> M["自动多轮 / 手动逐轮 + 用户插话"]
    M --> P
    R -- "已收敛" --> C["输出共识纪要 + 盲区清单 + 待拍板项（休眠待命）"]
```

---

## 协议效果示例（脱敏摘录）

一轮典型的 `blind_first` 四栏简报与外部推理顾问回应（不含主模型预设思路）：

```text
[目标] 为共享 state.json 的双进程插件设计最小并发写安全方案
[硬约束] 零第三方依赖；兼容 Windows / macOS / Linux；单文件 < 600 行
[实测事实] MCP 服务与 Dock sidecar 会并发调用 setConfig / appendRound
[待解问题] 锁超时接管如何避免误删存活进程锁？是否需要单调 rev？
```

```text
### [DeepSeek (deepseek-flash)]
1. [Blocker] 不能仅凭 TTL > 10s 强删锁目录，应结合 owner.json PID 存活探测（ESRCH）后再 rename 移走。
2. [Concern] Windows 重命名偶发 EPERM/EBUSY，需要退避重试与 .bak 读取兜底。
3. [Suggestion] 锁内重读 + 单调 rev CAS 最多重放 3 次，避免旧快照覆盖新字段。
[CONSENSUS]
```

> 提示：上方「界面预览」已附带真实 UI 代码渲染的脱敏截图；后续如需补充实机操作 GIF 欢迎提 PR。

---

## 兼容性与当前边界

| 维度 | 当前状态 |
| :--- | :--- |
| **Node.js 版本** | 安装器优先选择系统 **Node `>= 22`**（满足悬浮 Dock CDP sidecar 所需的内置 `globalThis.WebSocket`），若系统仅装 Node 18–21 则优先复用 Antigravity 内核（`v24`）；核心 MCP 与测试套件最低兼容 `>= 18`。 |
| **宿主注入降级** | Dock sidecar 每 `1.5s` 自动探测与重挂，状态记录于 `<dataDir>/dock-diag.log`；若宿主页面 DOM 改版导致底栏胶囊暂未挂载，左侧导航栏与右侧辅助栏 SEP-1865 面板仍可独立完整使用。 |
| **界面语言（i18n）** | 当前文档为中英双语，插件 UI 与默认提示词模板目前为**简体中文**；英文 UI 本地化仍在规划中。 |
| **可访问性（a11y）** | 悬浮抽屉支持拖拽、位置记忆与关闭按钮；完整的键盘焦点陷阱与 ARIA 标签体系将在后续版本补齐。 |

---

## 一键安装

零第三方依赖。核心 MCP 优先使用系统 `node`（`>= 18`），悬浮 Dock sidecar 使用 `globalThis.WebSocket`（需 `>= 22`）；未安装满足版本的 Node 时，安装脚本自动复用本机 Antigravity 内核（`ELECTRON_RUN_AS_NODE=1`）。

**Windows (PowerShell)：**
```powershell
git clone https://github.com/getep1275564148-ai/agy-roundtable-dock.git
cd agy-roundtable-dock
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

**macOS / Linux：**
```sh
git clone https://github.com/getep1275564148-ai/agy-roundtable-dock.git
cd agy-roundtable-dock
sh ./install.sh
```

安装完成后可通过以下方式打开 **「圆桌顾问」**：
1. **输入框底栏胶囊（推荐）**：点击对话输入框底栏的 **`✦ 圆桌 · 询问`** 胶囊按钮；
2. **左侧主导航栏**：展开左侧栏（`Ctrl+B`）→ **「圆桌顾问」**；
3. **对话右侧辅助栏**：点击右上角辅助栏 `+` 号 → **「圆桌顾问」**；
4. **对话快捷口令**：输入 `/council` 或「打开圆桌顾问面板」。

### 常用口令
| 口令 | 说明 |
| :--- | :--- |
| `/council` | 打开面板或唤起会诊 |
| `/council off` / `guided` / `auto` | 0 token 切换「关闭 / 询问 / 自动」 |
| `/council model <模型名>` | 切换并记住默认原生 Claude 模型 |
| `/council reset` | 结束休眠实例，下次以全新空白上下文重开 |

---

## 目录结构与测试

```text
agy-roundtable-dock/
├── plugin.json                # Antigravity 插件清单
├── mcp_config.json            # MCP stdio 启动配置
├── rules/AGENTS.md            # 自动镜像状态的轻量调度规则
├── skills/council/SKILL.md    # 七步圆桌会诊协议与去偏模板
├── src/
│   ├── council-helpers.mjs    # 分组/脱敏/四栏校验/跨阶段提示/纪要生成
│   ├── state-io.mjs           # mkdir 原子锁、CAS 持久化与 .bak 兜底
│   ├── state-store.mjs        # 会话状态机与 24h 模型列表缓存
│   ├── file-lock.mjs          # 共享跨进程原子 mkdir 文件锁与安全重命名
│   ├── secret-store.mjs       # 独立 secrets.json 隔离存取（无明文 .bak）
│   ├── provider-presets.mjs   # 15 个内置预设与 JSON 插件导入
│   ├── external-client.mjs    # 零依赖 OpenAI/Anthropic/Gemini 客户端
│   ├── mcp-handlers.mjs       # 工具 Schema 与并发外部调用编排
│   ├── mcp-server.mjs         # NDJSON / Content-Length 双协议 MCP 服务端
│   ├── panel-styles.mjs       # 侧栏样式、DOM 模板与纯辅助函数
│   ├── panel-render.mjs       # 侧栏席位、强度条与圆桌流渲染模块
│   ├── panel-html.mjs         # SEP-1865 MCP App 交互脚本
│   ├── verdict-gate.mjs       # 结构化判定门卫、同席位折叠与零复述校验
│   └── provider-probe.mjs     # 手动单家 SSE 推理兼容探针
├── sidecars/dock/
│   ├── server.mjs             # 悬浮 Dock sidecar 与诊断日志
│   ├── cdp-client.mjs         # 回环 CDP 注入客户端
│   ├── overlay-helpers.mjs    # 供应商表单与动作按钮事件绑定
│   ├── overlay-styles.mjs     # Shadow DOM 样式与抽屉模板
│   └── overlay-script.mjs     # 胶囊、手风琴、拖拽与乐观同步逻辑
├── scripts/install.mjs        # 跨平台安装与冒烟检查
└── test/run-tests.mjs         # 零依赖端到端单元与集成回归测试
```

运行本地全量测试（包含编码/行数 `<600` 门禁、`dist` 薄入口防漂移校验、状态机、锁与脱敏、推理模型 `max_tokens` 回归、Mock HTTP 外部并发、VM 浮窗交互及 MCP 双协议测试）：
```sh
npm test
# 或
node test/run-tests.mjs
```

更多文档：[安全策略与威胁模型 (SECURITY.md)](SECURITY.md) · [变更日志 (CHANGELOG.md)](CHANGELOG.md) · [贡献指南 (CONTRIBUTING.md)](CONTRIBUTING.md)

---

## 后续演进方向
- **远期可选**：英文 UI 本地化（i18n）、完整键盘焦点陷阱与 ARIA 支持。
- **远期可选（≥3 席）**：仅针对 `[Blocker]` 的轻量交叉复核开关（不引入全量匿名洗牌互评，避免成倍增加原生额度消耗）。

---

## 生态致谢与许可

本项目的部分思路受益于 Antigravity 与多模型协作社区的优秀开源实践，包括：
- [karpathy/llm-council](https://github.com/karpathy/llm-council)（多模型圆桌互审概念启发）
- [kdvlr/agy-council](https://github.com/kdvlr/agy-council)、[QUDAD-ENT/agy-roundtable](https://github.com/QUDAD-ENT/agy-roundtable)、[zzhiwen168/antigravity-pal-council](https://github.com/zzhiwen168/antigravity-pal-council)、[ryan-kel/agy-advisor](https://github.com/ryan-kel/agy-advisor) 等社区项目在去偏盲构、推理兼容探测、反噪声门卫等方面的公开经验。

各项目定位与技术栈各有侧重，本项目专注于**零依赖、双端悬浮 Dock 交互与稀缺原生额度的轻量按需会诊**。

采用 [MIT License](LICENSE) 开源。
