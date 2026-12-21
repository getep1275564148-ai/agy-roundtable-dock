# agy-roundtable-dock v0.6 架构共识与路线图

> 生成时间：2026-12-19 | 基于 `v0.5.0` (`f8f6430`) | 4 席圆桌全票 `[CONSENSUS]`（`PASS` / `0` 未关 `[Blocker]`）

## 一、4 项候选借鉴功能裁决

| 编号 | 候选功能 | 判决 | 最小侵入实现边界 | 明确克制 / 不做项 |
| :--- | :--- | :--- | :--- | :--- |
| ① | `3+` 席轻量 `[Blocker]` 交叉复核 | **部分做**（4/4） | 仅在 `src/panel-html.mjs`（侧栏，余量 91 行）加默认关闭开关（仅 `>= 3` 席可点，不增计费调用）。 | 冻结不动 `sidecars/dock/overlay-script.mjs`（557/600）；未来浮窗真要加开关，先抽 `overlay-toggles.mjs`。 |
| ③a | 外部正式调用内部 SSE 流式聚合（防 524） | **部分做·最高优先**（3/4） | 新建纯函数模块 `src/sse-aggregate.mjs`（探针与正式调用共用）；`external-client.mjs` 内部消费流（覆盖分帧、`UTF-8` 分片、`[DONE]`、心跳、超时/中止、截断报错），对外返回值与协议零改动。 | 不改 MCP 事件流协议，保留非流式回退路径。 |
| ③b | `fallbackModel` 自动降级 | **克制/可选** | 仅允许无 UI 的内部可选配置键（默认关闭，仅在 524/超时重试 1 次）。*kimi 提醒：跨模型重试存在重复计费与混入异质意见风险，已部分输出或状态不明时严禁自动重试。* | 不做 UI、不做多级回退链、不进 `src/state-store.mjs`（551/600）。 |
| ② | 零复述审批 (`Zero-Reemission`) | **延后至 DSH**（3/4） | 现有审批载荷不含 `agreed/rev/checked`；留待 DSH 统一审批事件模型后再定协议。 | 不扩现有 Schema、不进 UI（`src/verdict-gate.mjs` 内 `validateApprovalNote` 标注为 DSH 预留纯函数或按需清理）。 |
| ④ | 敏感文件拦截清单 + `fenceFor` | **不做**（4/4） | 当前插件纯思考不读文件、无攻击面。 | 核心层零代码；未来若引入读文件/拼 diff 能力，统一归入 DSH 适配层 `context-builder` 实现。 |

## 二、结构保护原则（冻结红线）

- **冻结扩写**：`src/state-store.mjs`（551/600）与 `sidecars/dock/overlay-script.mjs`（557/600）原则上不再直接叠加新业务代码。
- **新功能模块化**：新增能力一律落为独立、零依赖、可单测的 ESM 纯函数模块（如 `src/sse-aggregate.mjs`、`adapters/dsh/*`）。
- **核心与宿主解耦**：`src/` 核心模块保持零宿主耦合，通过环境变量（如 `ROUNDTABLE_DATA_DIR`）与薄适配层（`adapters/dsh/`）同时服务 Antigravity 2.0 与 DeepSeek Harness (DSH)。

## 三、推荐实施顺序

1. **DSH 插件完整适配包**（交由外部协作者独立开发，基于 `backup/v0.5.0-pre-dsh` 隔离基线，下周回传验收）
   - `ROUNDTABLE_DATA_DIR` 数据目录解耦
   - `hostAdapter: "dsh"` 无原生 Claude 席位模式（仅外部多模型圆桌并发 + 标准 MCP）
   - `adapters/dsh/` 独立适配层（含 `dsh-mcp-entry.mjs`、DSH manifest 模板、精简 `SKILL.md`、可选 `context-builder.mjs` 含敏感文件拦截与 `fenceFor`、DSH 统一零复述审批协议草案）
2. **Antigravity 侧核心微增强**（独立小步提交）：`src/sse-aggregate.mjs`（防 524）→ 侧栏 `blockerCrossCheck` 默认关闭开关 →（可选）无 UI `fallbackModel` 配置键评估。
