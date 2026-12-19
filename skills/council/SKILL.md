---
name: council
description: 唤起完全空白无上下文的原生 Claude 与自建 API 多模型圆桌顾问，对当前任务进行去偏评估、并发盲审与收敛互辩，或管理关闭/询问/自动三档开关、模型席位与重置。
---

# 圆桌顾问（`/council`）多模型圆桌协议

> **底层引擎授权声明**：本 Skill 明确指示主会话 Agent 调用内置 `swarm` 工具（`models`、`status`、`add`、`kill`）拉起账号下的原生 Claude 空白顾问，并可通过 `council_panel({ op: "call_external" })` 并发调用用户配置的自建 API 模型。**对用户沟通时严禁暴露 `swarm`、`worker`、`kill` 等内部术语**，统一使用「顾问」「圆桌会诊」「休眠待命」「重开空白顾问」。

## 快捷口令识别

- `/council` 或「打开顾问面板」→ 调用 `council_panel({ op: "get", sessionId })` 并引导用户在底栏浮窗或右侧栏操作。
- `/council off|关闭`、`/council guided|询问`、`/council auto|自动` → 调用 `council_panel({ op: "set_config", mode, sessionId })`。
- `/council model <模型名>` → 调用 `council_panel({ op: "set_config", selectedModel: "<模型名>", sessionId })`。
- `/council reset|重开` → 调用 `council_panel({ op: "mark_reset", sessionId })`，若存在休眠原生顾问则逐一 `swarm(action="kill", name=...)`。

---

## 七步圆桌会诊协议

### Step 1：读取实时配置与参会席位
调用 `mcp_agy-council_council_council_panel`（若未直呼则 `call_mcp_tool(ServerName: "agy-council_council", ToolName: "council_panel", Arguments: { op: "get", sessionId })`）：
- 若 `mode === "off"` 且非用户显式强唤，立即停止（0 外部消耗）。
- 读取 `config.selectedSeats`（如 `["native:Claude Opus 5.5 (High)", "ext:ext-123"]`）、`config.externalProviders`、`briefCharLimit`（默认 `1800`）、`session.workerNames`、`resetRequested`。

### Step 2：生命周期与话题新鲜度检查
- 若 `session.workerNames`（或 `workerName`）非空，调用 `swarm(action="status")` 核对原生顾问状态。
- 若 `resetRequested === true` 或切换至全新不相关话题：先 `swarm(action="kill", ...)` 销毁旧原生实例，确保新席位 100% 空白。
- 若属于同一话题续聊且原生实例处于 `waiting`：直接 `@<workerName>` 发送增量问题即可；外部席位直接传 `resetHistory: false` 续聊。

### Step 3：动态校准原生 Claude 模型（24h 缓存免重复往返 · 严禁冒充）
若 `selectedSeats` 含原生 `native:...` 席位且 `nativeModelsCacheFresh !== true`（距上次校准已超 24 小时，或 `knownClaudeModels` 为空），调用 `swarm(action="models", all=true)`：
1. 仅提取真实返回的 Claude 系列模型（含 `claude` / `opus` / `sonnet` / `haiku`），调用 `council_panel({ op: "sync_models", models: claudeModels, sessionId })`（自动剔除不存在的幽灵模型并刷新缓存时间戳）。
2. **硬熔断**：若目标原生模型不可用或后续报额度耗尽，调用 `council_panel({ op: "error", sessionId, error })` 如实告知用户并**立刻停止**，绝不回退 Gemini 冒充。

### Step 4：自适应去偏简报 + 字数锁（`1800 / 3000` 两档）
- **新方案构思 / 架构选型（`strategy: "blind_first"`）**：首轮**必须**使用四栏硬模板，隐去主模型预设方案防带节奏：
  - `[目标]` / `[硬约束]` / `[实测事实]` / `[待解问题]`（缺失项写 `（未提供）`）
- **既有方案审查 / 故障排查（`strategy: "red_team"`）**：严格分出 `[客观事实与约束]` 与 `[待审方案/当前假设]` 两段。
- **跨主题提醒**：若面板提示 `resetSuggested=true`（跨大阶段/子主题或轮次偏长），优先先重开空白顾问防上下文惯性。
- **档位把关**：`guided` 档且用户未确认简报时，先调 `await_approval` 等用户点头；`auto` 档或用户点击浮窗「发起评估/圆桌会诊」时直接进入 Step 5。

### Step 5：并发拉起全部参会席位（顾问隔离保护）
先调用 `council_panel({ op: "begin", sessionId, topicSummary, strategy, modelUsed, workerName, workerNames, activeSeats, brief })`（自动写入 `advisor-guard.json` 隔离窗口）：
1. **原生 Claude 席位**（每个 `native:...` 独立命名如 `council-opus`、`council-sonnet`，不传 `fork`）：
   - `composedPrompt` **最开头必须保留 `[AGY-COUNCIL-ADVISOR]` 标记**与四条铁律（零工具、`[NEED_INFO]`、高密度零寒暄、单向终结 `[CONSENSUS]` / `[NEED_USER_DECISION]`），便于兼容本地自定义提示词隔离钩子纯净直通。
   - 多个原生席位在同一 turn 并发调用 `swarm(action="add", ...)`。
2. **外部 API 模型席位**（所有 `ext:...`）：
   - 与原生席位并发调用 `council_panel({ op: "call_external", sessionId, seatIds, prompt: brief, resetHistory: true })`，由 MCP 服务端并发请求所有自建 API 模型并自动落盘统计真实 token。

### Step 6：多模型圆桌交叉收敛（自动多轮 / 手动逐轮双模式）
每收到各席位本轮回复后：
1. 将原生顾问回复通过 `council_panel({ op: "round", sessionId, actor: "claude", seatId, seatLabel, seatKind: "native", content })` 记入面板（外部席位已由 `call_external` 自动记入）。
2. 检查控制信号：**若 `abortedByOff === true` 或 `pauseRequested === true`**，立刻终止讨论进入 Step 7。
3. **圆桌收敛判断**：
   - 若所有席位均已输出 `[CONSENSUS]` 或 `[NEED_USER_DECISION]` 且无待处理 `pendingUserInterjection`：**严禁再向任何席位发感谢/确认消息**（零寒暄税），直接进入 Step 7。
   - 若仍有分歧或 `[NEED_INFO]`：
     - **若 `cadence === "step_manual"`（手动逐轮）**：立即调用 `council_panel({ op: "await_next_round", sessionId, summary: "本轮核心分歧摘要" })`，在主会话简短列出本轮各方分歧，等待用户点击浮窗「▶ 继续下一轮交锋」「⚡ 自动辩至共识」或「✓ 立即收口」后再推进。
     - **若 `cadence === "auto_consensus"`（自动多轮，默认）**且未达到 `maxAutoRounds`（默认 6 轮）：主模型无需等待用户，直接汇总各方分歧 + 补充事实 + 用户插话，先调 `council_panel({ op: "round", actor: "gemini", ... })`，再**仅向尚未收敛的席位**发送精简增量反驳（原生 `@<workerName>`，外部 `call_external`），自动持续交锋直至达成共识。

### Step 7：结构化收口与休眠待命
调用 `council_panel({ op: "conclude", sessionId, summary, blindSpots, pendingDecisions })`（原生席位留存后台 `waiting` 休眠 0 消耗），并向用户输出：
1. **圆桌共识方案**
2. **各模型指出的关键盲区与分歧收敛点**
3. **待你拍板的取舍项**（若无则写「无，可直接执行」）
