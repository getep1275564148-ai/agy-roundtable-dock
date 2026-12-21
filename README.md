# ✦ agy-roundtable-dock（圆桌顾问）

**把被忽视的稀缺 Claude 额度用在刀刃上 · 面向 Google Antigravity 2.0 的零依赖多模型圆桌顾问插件**

**简体中文** · **[English Documentation (README_EN.md) →](README_EN.md)**

[![Version: v0.6.1](https://img.shields.io/badge/version-v0.6.1-60a5fa.svg)](CHANGELOG.md)
[![CI](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/ci.yml/badge.svg)](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/ci.yml)
[![CodeQL](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/codeql.yml/badge.svg)](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/codeql.yml)
[![Zero Dependencies](https://img.shields.io/badge/runtime-Zero--Dependency%20Node%20ESM-34d399.svg)](#目录结构与测试)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-94a3b8.svg)](#一键安装)
[![License: MIT](https://img.shields.io/badge/license-MIT-slate.svg)](LICENSE)

> **为什么需要它？** 在 Google Antigravity 中，用户的 Gemini 与 Claude 往往拥有两套独立额度——Gemini 充沛适合日常编码、读文件和执行命令，而 **Claude 额度稀缺，平时容易要么迅速耗尽、要么长期闲置被忽视**。
>
> `agy-roundtable-dock` 在不切换主会话模型、不反复搬运上下文的前提下，按需唤起**完全空白、零上下文、纯思考**的原生 Claude 顾问，并可与 DeepSeek / Kimi / MiniMax / OpenRouter / Ollama 等外部 API 模型并发组成**圆桌会议**，通过先盲审、后随机匿名互辩收敛出高质量决策与盲区清单——**用极少的 Claude 额度，换取关键节点的多模型高性价比把关。**

*命名与兼容性说明：GitHub 仓库名为 **`agy-roundtable-dock`**，插件内部 ID 保持为 `agy-council`，用于兼容既有 `plugin_data/agy-council/` 数据目录、规则镜像与 MCP 服务注册名，避免破坏性迁移。*

---

## 界面预览（真实插件 UI 代码 · 脱敏演示数据）

> 以下三张图片直接由本仓库真实源码（`buildOverlayRuntimeCode()` 与 `renderPanelHtml()`）在无头 Chromium 中以脱敏演示状态渲染截取，不含任何个人工作区、真实密钥或会话记录。

| 悬浮抽屉（标准模式） | 悬浮抽屉（完整模式 + 圆桌流） | 右侧边栏（SEP-1865 MCP App） |
| :---: | :---: | :---: |
| ![悬浮抽屉标准模式](assets/demo-dock-standard.png) | ![悬浮抽屉完整模式](assets/demo-dock-detailed.png) | ![SEP-1865 侧栏面板](assets/demo-side-pane.png) |

---

## 实测数据与工程指标

以下数据全部来自本仓库源码统计、自动化测试与本地多模型实测记录（未虚构任何基准分数）：

| 维度 | 实测值 / 现状 | 说明 |
| :--- | :--- | :--- |
| **外部 npm 依赖** | **`0`** | 纯 Node ESM 标准库实现，供应链攻击面极小，全部源码可逐文件审计 |
| **核心运行模块** | **`26` 个文件** | `src/` 20 个 + `sidecars/dock/` 6 个，**单文件严格 `< 600` 行**（最大 `overlay-script.mjs` 578 行） |
| **自动化回归测试** | **核心 `1,547` 行 + DSH `10/10`** | 覆盖锁并发、秘密隔离、CDP 过滤、判定门卫、SSE 聚合、VM 浮窗点击、提示词硬锁与 `url-guard` |
| **CI 与安全扫描** | **`4` 矩阵 + CodeQL** | `ubuntu` (Node 20/22)、`windows` (Node 22)、`macos` (Node 22) + 原生 CodeQL `security-extended` |
| **内置外部供应商** | **`16` 家预设 + JSON 插件** | 含 DeepSeek、Kimi（含 `kimi-k3.1-pro`）、MiniMax、OpenCode、OpenRouter、Ollama 等 |
| **省额度护栏** | **`1800 / 3000` 字锁 + `<= 500` 字约束** | 外加 24h 原生模型列表缓存、休眠待命（0 消耗）与跨议题重开提醒 |
| **真实 2 轮匿名互辩实测** | **3 席推翻首轮判断** | `Opus 5.5 + DeepSeek + kimi` 在第 2 轮隐藏模型名（随机乱序 `席位 A/B/C`）后，直接抓出嵌套正则绕过（`[AGY-[AGY-]...]`）并从“静默剥离”改判为“保存时硬拒绝” |
| **4 席延迟/开销观察** | **按需选席最划算** | 实测中 `kimi` 带来小幅真实增量；`minimax` 推理响应耗时约 **23–59 秒**（单次最高约 **6,730 tok**，曾触达 60s 超时），这也是本项目引入 `src/sse-aggregate.mjs` SSE 流式聚合并把席位选择完全交给用户自由搭配的原因 |
| **UI 稳定度** | **0px 跳动 + 精确锚定** | 顶栏单行锁定，`中 ↔ EN` 切换零布局跳动；底栏胶囊以 `position: fixed` 精确贴在「极速」模式按钮左侧 `8px`（不改动底栏 DOM，彻底告别左右横跳） |

---

## 详细功能介绍

### 1. 双端可视化入口（不抢视野、零切换成本）
- **输入框「极速」左侧悬浮胶囊（推荐）**：通过本地回环 CDP 在主会话右下角「极速」等模式按钮左侧 `8px` 精确对齐渲染 `✦ 圆桌 · 自动` 胶囊（垂直居中、零 DOM 侵入），点击就地展开**可拖拽、位置记忆、平滑手风琴动画**的悬浮会诊抽屉。
- **右侧辅助栏 / 左侧全局入口**：完整实现 SEP-1865 MCP App 协议，与悬浮窗实时共享同一份状态。
- **三档密度 & 双语秒切**：支持 **极简 / 标准 / 完整** 三档密度；顶部 **`EN / 中`** 按钮 0 token 实时切换简体中文 / 英文界面（单行定宽，零布局跳动）。
- **分体胶囊席位控制**：每个模型按钮左侧一键开关参会，右侧就地展开思考强度（`Low / Medium / High`）或外部模型快速切换托盘（已添加外部席位事后仍可切换 `默认 / Low / Med / High`）。
- **右上角 `⚙` 策略设置抽屉**：浮窗与侧栏右上角均提供独立齿轮按钮，收起时主面板保持清爽，展开即可管理任务模式、辩论策略与自定义提示词（支持 `Escape` 逐层关闭与 `Tab` 焦点陷阱）。

### 2. 四套差异化任务模式（2×2 悬浮卡片，自由选席）
原生 `<select>` 下拉框无法展示悬浮说明，因此本项目采用 **2×2 卡片按钮 + 括号场景 + 悬浮特点弹窗**（已移除冗余 `（默认）` 标记与重复系统白色 `title` 提示框）。**席位数量完全由用户自由勾选**，「推荐 X–Y 席」仅作为参考显示在「参会席位」右侧：

| 任务模式 | 适用场景 | 默认策略 | 输出结构 |
| :--- | :--- | :--- | :--- |
| **盲审决策（选型拍板）** | 常规架构选型、方案二选一 | 匿名互辩开 / 分工关 / 按需互辩 | 结论 · 置信度(0-100) · 关键假设(≤3) · 最强反例 · 签批与回退条件 |
| **红队拆解（上线审风险）** | 上线前审查、安全与故障审计 | 匿名互辩开 / 自动分工 / 强制 1 轮互辩 | 漏洞/路径 · 触发条件 · 严重度 · 最小修复（禁止夸优点） |
| **事实核验（查文档与报错）** | API 兼容、文档核对、疑难排查 | 匿名互辩开 / 分工关 / 按需互辩 | 主张 · 证据来源 · 反例 · 未知项（严禁无证据断言） |
| **分维并行（复杂架构调研）** | 开放调研、多维复杂系统设计 | 匿名互辩开 / 自动分工 / 按需互辩 | 本维 Top 3 洞察 · 跨维潜在冲突点（含防隧道视野逃生条款） |

### 3. 五项自动保存辩论开关 + 常驻风险提示
所有开关与模式**自动保存**；偏离预设时自动切换为「**自定义**」并记住 `lastCustomSnapshot`，可随时切回上次自定义配置。每个开关右侧的 `i` 图标**常驻显示**（安全态低对比中性色，风险态亮起琥珀黄），悬浮只说明对应操作导致的风险后果：

| 开关 | 可选值 | 风险提示（悬浮 `i` 可见） |
| :--- | :--- | :--- |
| **匿名互辩** | 开启 / 关闭 | 关闭匿名互辩可能导致模型盲从强模型 |
| **角色/维度分工** | 关闭 / 自动池 / 自定义（1–8 项） | 关闭角色分工可能导致多席观点重叠（开启后超额席位自动转为「跨维整合与漏网补盲」，并允许附带 ≤1 条跨维致命告警） |
| **交叉讨论** | 按需 / 强制 1 轮 / 关闭 | 关闭会跳过互相纠错；强制 1 轮会多耗 1 轮时间与额度 |
| **定向补充** | 关闭 / 开启 | 开启定向补充可能导致发散并增加 token 消耗 |
| **主模型参与** | 关闭 / 参与 | 开启主模型参与仅对他席匿名，主模型仍可见来源 |

### 4. 安全单文本框提示词编辑器（手动保存 + 双重硬锁）
- **极简编辑体验**：单一纯文本 `<textarea>` 编辑任务指导（无繁琐分槽、UI 不展示不可修改的硬锁框），改动后点击「保存提示词」生效，支持「放弃修改」「恢复默认」与「全部初始化」（旧配置自动备份至 `prompt-profiles.prev.json`）。
- **纵深安全校验**：
  - 保存时**硬拒绝**控制字符、`{{}}` 二次模板插值、`[AGY-...]` / `[HARD-LOCK-END]` / `<system>` / 伪造判定终结符及提示词覆盖注入语句；
  - 运行期始终强制包裹代码级首尾硬锁常量（`HARD_LOCK_HEADER` / `HARD_LOCK_FOOTER`），并执行不动点剥离兜底（防止嵌套字符串绕过）；
  - 配置文件损坏时自动留存 `prompt-profiles.corrupt.json` 并安全回落出厂预设。

### 5. 三档全局介入开关 + 去偏护栏
- **关闭（`off`）**：全程静默，0 外部/Claude 消耗。
- **询问（`guided`，初次默认）**：高杠杆节点（新方案 / 选型 / 多文件改造前 / 疑难排查）先出简报等你拍板。
- **自动（`auto`）**：自动并发拉起所选席位会诊至共识。
- **推进节奏**：支持 **自动多轮（辩至共识，默认上限 6 轮）** 与 **手动逐轮（逐轮拍板、可随时插话纠偏或一键收口）**。
- **额度与质量护栏**：
  - `blind_first` 四栏硬模板（`[目标]` / `[硬约束]` / `[实测事实]` / `[待解问题]`）+ `red_team` 挑刺模式；
  - 结构化判定门卫（`src/verdict-gate.mjs`）：剥离代码块后仅认严格末行 `[CONSENSUS]` / `[NEED_USER_DECISION]` / `[NEED_INFO]`，缺省 fail-closed，`[Blocker]` 与跨席位永不去重；
  - 一键轻量 SSE 推理探针（`src/provider-probe.mjs`）：`max_tokens: 64` 实测 `TTFT / TTFC / SSE / reasoning_tokens / effort`；
  - 可选 `≥ 3` 席 `[Blocker]` 轻量交叉复核（`src/blocker-crosscheck.mjs`，默认关闭）；
  - SSE 流式聚合（`src/sse-aggregate.mjs`）：长推理阶段保持连接活性防 524 超时，支持 HTTP 400 自动回退非流式与推理模型 `temperature` / `reasoning_effort` 自动降级重试。

### 6. 16 家外部 API 生态 & DSH 适配器（实验性）
- **16 个内置预设**：DeepSeek、Kimi / Moonshot（含 `kimi-k3.1-pro`）、MiniMax（国内端 `api.minimaxi.com/v1`）、OpenCode、OpenRouter、SiliconFlow 硅基流动、智谱 GLM、通义千问 DashScope、火山方舟 Doubao、xAI Grok、Groq、Ollama 本地、OpenAI、Anthropic、Google Gemini、自定义。
- **纯数据 JSON 插件导入** + **填 Key 防抖 700ms 自动拉取 `/models`**（自动剔除不在列表内的过时默认模型）。
- **DSH 适配器（`adapters/dsh/`，DSH 版本正在开发中）**：提供独立 MCP 入口、敏感文件拦截清单、动态反引号围栏 `fenceFor`、版本绑定审批协议与本地面板服务（`npm run test:dsh`，当前 `10/10` 通过，与 Antigravity 数据目录严格隔离）。

### 7. 本地安全与跨进程一致性
- **密钥隔离**：API Key 仅存于 `<dataDir>/secrets.json`（无明文 `.bak`，前端仅露末 4 位 `••••abcd`；POSIX `0600`，Windows 依赖用户目录 ACL，完整威胁模型见 [SECURITY.md](SECURITY.md)）。
- **CDP 注入收窄**：`sidecars/dock/cdp-client.mjs` 先验证 `/json/version` 浏览器标识（`1 MB` 上限），`target.url` 白名单仅允许 `vscode-webview:`、`vscode-file:` 与回环 HTTP/HTTPS（已移除 `file:` / `app:` / `electron:`）。
- **URL 守卫模块**：`src/url-guard.mjs` 提供非回环强制 HTTPS、精确回环匹配（防 `localhost.evil.com`）、禁 `userinfo` 凭据及跨源重定向剥离 `Authorization`。
- **响应与锁保护**：`2 MB` 响应体上限、报错先截断再脱敏、`src/file-lock.mjs` 统一跨进程原子 `mkdir` 锁 + Windows `EPERM/EBUSY/EACCES` 退避重试。

---

## 工作流程

```mermaid
flowchart LR
    U["主会话高杠杆任务 / 点击「极速」左侧胶囊"] --> G{"三档开关检查"}
    G -- "off" --> S["静默跳过（0 消耗）"]
    G -- "guided / auto" --> B["生成四栏简报（1800/3000 锁）+ 选定任务模式"]
    B --> P["第 1 轮：并发盲审（各席互不可见）"]
    P --> N["原生 Claude 席位（空白 · 纯思考）"]
    P --> E["外部 API 席位（SSE 聚合 · <=500字精炼）"]
    N --> D{"按需 / 强制 1 轮交叉互辩"}
    E --> D
    D -- "仍有分歧 / Blocker" --> X["随机乱序匿名互辩（席位 A/B/C）+ 可选用户插话"]
    X --> C["输出共识纪要 + 盲区清单 + 待拍板项（休眠 · 0 消耗）"]
    D -- "已收敛" --> C
```

---

## 一键安装

零第三方依赖。核心 MCP 与测试要求 **Node `>= 20`**（悬浮 Dock sidecar 使用内置 `globalThis.WebSocket`，优先选择系统 Node `>= 22` 或自动复用本机 Antigravity 内核 `v24`）。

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

打开方式：
1. **输入框「极速」左侧胶囊（推荐）**：点击 `✦ 圆桌 · 询问`；
2. **左侧主导航栏**：`Ctrl+B` → **「圆桌顾问」**；
3. **右侧辅助栏**：点击 `+` → **「圆桌顾问」**；
4. **对话口令**：`/council`（支持 `/council off | guided | auto`、`/council model <模型名>`、`/council reset`）。

---

## 目录结构与测试

```text
agy-roundtable-dock/
├── plugin.json                # Antigravity 插件清单
├── mcp_config.json            # MCP stdio 启动配置
├── rules/AGENTS.md            # 自动镜像状态的轻量调度规则
├── skills/council/SKILL.md    # 圆桌会诊协议与去偏模板
├── src/                       # 20 个核心模块（均 < 600 行）
│   ├── prompt-profiles.mjs    # 4 套预设、5 项开关、硬锁组装与校验
│   ├── panel-profiles-ui.mjs  # 侧栏策略设置卡片与单文本框编辑器
│   ├── sse-aggregate.mjs      # 零依赖 SSE 流式聚合器
│   ├── url-guard.mjs          # HTTPS / 精确回环 / 重定向剥离守卫
│   ├── verdict-gate.mjs       # 结构化判定门卫与零复述校验
│   ├── blocker-crosscheck.mjs # 可选 >=3 席 [Blocker] 匿名交叉复核
│   ├── provider-probe.mjs     # 轻量 SSE 推理兼容探针
│   ├── external-client.mjs    # OpenAI / Anthropic / Gemini 兼容客户端
│   ├── provider-presets.mjs   # 16 家内置预设与 JSON 插件导入
│   ├── ui-i18n.mjs            # zh-CN / en-US 1:1 双语词典
│   └── ...                    # 状态机、锁、秘密隔离、MCP 与侧栏渲染
├── sidecars/dock/             # 6 个悬浮 Dock 模块（均 < 600 行）
│   ├── cdp-client.mjs         # 收窄白名单 + /json/version 校验 CDP 客户端
│   ├── overlay-profiles.mjs   # 浮窗右上角 ⚙ 策略抽屉
│   ├── overlay-script.mjs     # 胶囊锚定、拖拽、手风琴与乐观同步
│   └── ...                    # sidecar 服务、样式与表单绑定
├── adapters/dsh/              # DeepSeek Harness 适配器（实验性，10/10 测试通过）
├── scripts/install.mjs        # 跨平台安装与冒烟检查
└── test/run-tests.mjs         # 1,547 行零依赖核心回归测试
```

运行测试：
```sh
npm test          # 核心套件（含静态行数/编码门禁、CDP/锁/脱敏/UI/MCP 回归）
npm run test:dsh  # DSH 适配器套件（10/10 测试）
```

更多文档：[安全策略与威胁模型 (SECURITY.md)](SECURITY.md) · [变更日志 (CHANGELOG.md)](CHANGELOG.md) · [贡献指南 (CONTRIBUTING.md)](CONTRIBUTING.md)

---

## 生态致谢与许可

部分思路受益于开源社区实践，包括 [karpathy/llm-council](https://github.com/karpathy/llm-council)、[kdvlr/agy-council](https://github.com/kdvlr/agy-council)、[QUDAD-ENT/agy-roundtable](https://github.com/QUDAD-ENT/agy-roundtable)、[zzhiwen168/antigravity-pal-council](https://github.com/zzhiwen168/antigravity-pal-council)、[ryan-kel/agy-advisor](https://github.com/ryan-kel/agy-advisor)。各项目定位与技术栈各有侧重，本项目专注于**零依赖、双端悬浮 Dock 交互与稀缺原生额度的轻量高性价比会诊**。

采用 [MIT License](LICENSE) 开源。
