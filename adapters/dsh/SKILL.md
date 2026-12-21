---
name: roundtable-dsh
description: 在 DeepSeek Harness (DSH) 中调用外部多模型圆桌顾问进行并发盲审、安全脱敏简报构造、结构化判定、零复述审批与本地可视化面板管理。
---

# Roundtable Advisor (DSH) / 圆桌顾问（DSH 适配版）

本 Skill 面向 **DeepSeek Harness (DSH)** 纯 MCP 宿主环境，通过 `@deepseek-ai/dsh-mcp-client` 挂载的 `mcp__agy-council__*` 工具完成外部多模型并发盲审与收敛，完全解耦 IDE 浮窗与 CDP 侧车。

## 快捷操作
- **打开可视化控制面板**：调用 `mcp__agy-council__dsh_panel_url({})`，返回本机 `127.0.0.1` 浏览器面板链接（支持可视化配置外部模型、切换档位/语言、查看轮次与插话）。
- **配置外部模型席位**：调用 `mcp__agy-council__app_manage_provider({ action: "save", ... })` 录入至少 1 个（建议 2–4 个）外部 API 席位（`ext:*`），并用 `action: "probe"` 或 `"test"` 验证连通性。

## 强制四阶段圆桌流程

### 阶段 1：安全去偏简报（`dsh_build_brief` + `blind_first`）
1. 优先调用 `mcp__agy-council__dsh_build_brief({ goal, constraints, facts, questions, snippets })` 生成四栏硬模板简报；该工具自动拦截敏感路径（`.env*`、`*.key`、`*.pem`、`*secrets*` 等）、脱敏行内密钥并用动态反引号围栏包裹代码片段。
2. 调用 `mcp__agy-council__council_panel({ op: "begin", sessionId, topicSummary, strategy: "blind_first", activeSeats: ["ext:..."], brief })` 初始化会话。

### 阶段 2：并发外部盲审与判定门卫（内置 SSE 防 524 流式聚合）
1. 调用 `mcp__agy-council__council_panel({ op: "call_external", sessionId, prompt: brief, resetHistory: true })` 并发调用全部勾选的 `ext:*` 席位。
2. 每席位末尾须输出分级标签（`[Blocker]` / `[Concern]` / `[Suggestion]`）及严格末行结论：`[VERDICT: PASS]`（或 `[CONSENSUS]`）、`[VERDICT: REVISE]`、`[NEED_USER_DECISION]` 或 `[NEED_INFO]`。
3. 服务端自动运行 `verdict-gate.mjs` 汇总全席位判定；仅第 2 轮起全票 `PASS` 且 `0` 未关 `[Blocker]` 允许短路收口。

### 阶段 3：可选轻量 `[Blocker]` 交叉复核（`>= 3` 席）
- 仅当参会席位 `>= 3`、存在未关 `[Blocker]` 且开启 `blockerCrossCheck: true` 时，服务端自动生成匿名聚焦复核提示词，仅针对未关 `[Blocker]` 复核。

### 阶段 4：零复述审批（`dsh_verify_approval`）与结构化收口（第 2 轮起）
1. 第 1 轮严禁零复述放行，必须输出完整独立发现。
2. 第 2 轮起，若当前版本 `rev` 下已无未关 `[Blocker]` 且席位同意定稿，调用 `mcp__agy-council__dsh_verify_approval({ agreed: true, rev, checked, seatId, roundNumber, currentRev, openBlockers })` 校验通过后，再调用 `mcp__agy-council__council_panel({ op: "conclude", sessionId, summary, blindSpots, pendingDecisions })` 输出定稿共识、关键盲区与待拍板项。
