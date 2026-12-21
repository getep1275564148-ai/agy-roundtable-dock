/**
 * MCP tool schemas and external roundtable / provider orchestration helpers.
 */
import { ADVISOR_EXTERNAL_PROMPT, formatSeatLabel, parseSeatId, redactSecretText } from "./council-helpers.mjs";
import { callExternalAdvisor, fetchProviderModels, testExternalProvider } from "./external-client.mjs";
import { formatProbeSummary, probeExternalProvider } from "./provider-probe.mjs";
import { evaluateRoundVerdicts, extractTaggedFindings } from "./verdict-gate.mjs";
import { buildBlockerCrossCheckPrompt, evaluateBlockerCrossCheck, summarizeCrossCheckDecision } from "./blocker-crosscheck.mjs";

export const PANEL_URI = "ui://agy-council/panel.html";

export function buildToolDefinitions() {
  return [
    {
      name: "council_panel",
      title: "圆桌顾问",
      description:
        "打开或更新「圆桌顾问」会诊面板，读取/修改全局档位、模型席位、1800/3000 简报字数锁，或同步空白 Claude 与外部 API 顾问的并发圆桌讨论与结论。",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          op: {
            type: "string",
            enum: [
              "get",
              "set_config",
              "sync_models",
              "await_approval",
              "await_next_round",
              "begin",
              "round",
              "call_external",
              "conclude",
              "mark_reset",
              "error",
            ],
            description: "操作类型，省略时默认为 get。",
          },
          sessionId: { type: "string", description: "当前主会话 ID 或稳定话题键。" },
          mode: { type: "string", enum: ["off", "guided", "auto"] },
          cadence: { type: "string", enum: ["auto_consensus", "step_manual"] },
          maxAutoRounds: { type: "number" },
          selectedModel: { type: "string" },
          selectedSeats: { type: "array", items: { type: "string" } },
          uiDensity: { type: "string", enum: ["compact", "standard", "detailed"] },
          uiLocale: { type: "string", enum: ["zh-CN", "en-US"] },
          briefCharLimit: { type: "number" },
          bypassArmorForAdvisor: { type: "boolean" },
          blockerCrossCheck: { type: "boolean", description: "可选（>=3 席）：仅针对未关 [Blocker] 生成匿名轻量交叉复核提示词（默认 false）。" },
          models: { type: "array", items: { type: "string" } },
          topicSummary: { type: "string" },
          strategy: { type: "string", enum: ["blind_first", "red_team", "followup"] },
          modelUsed: { type: "string" },
          workerName: { type: "string" },
          workerNames: { type: "array", items: { type: "string" } },
          activeSeats: { type: "array", items: { type: "string" } },
          brief: { type: "string" },
          allowLongBrief: { type: "boolean" },
          actor: { type: "string", enum: ["gemini", "claude", "user"] },
          seatId: { type: "string" },
          seatLabel: { type: "string" },
          seatKind: { type: "string", enum: ["main", "native", "external", "user"] },
          seatIds: { type: "array", items: { type: "string" } },
          prompt: { type: "string" },
          systemPrompt: { type: "string" },
          resetHistory: { type: "boolean" },
          kind: { type: "string" },
          content: { type: "string" },
          summary: { type: "string" },
          blindSpots: { type: "array", items: { type: "string" } },
          pendingDecisions: { type: "array", items: { type: "string" } },
          error: { type: "string" },
        },
      },
      _meta: {
        ui: { resourceUri: PANEL_URI, visibility: ["model", "app"] },
        "com.google.antigravity/ui": {
          entrypoints: [
            { type: "aux_pane", title: "圆桌顾问" },
            { type: "global", title: "圆桌顾问" },
          ],
        },
      },
    },
    {
      name: "app_get_state",
      title: "获取顾问状态",
      description: "供面板 UI 拉取全局配置与当前会话快照。",
      inputSchema: { type: "object", properties: { sessionId: { type: "string" } } },
      _meta: { ui: { visibility: ["app"] } },
    },
    {
      name: "app_set_config",
      title: "更新顾问配置",
      description: "供面板 UI 0-token 切换档位、模型席位、面板密度或外部提示词隔离开关。",
      inputSchema: {
        type: "object",
        properties: {
          mode: { type: "string", enum: ["off", "guided", "auto"] },
          cadence: { type: "string", enum: ["auto_consensus", "step_manual"] },
          maxAutoRounds: { type: "number" },
          selectedModel: { type: "string" },
          selectedSeats: { type: "array", items: { type: "string" } },
          uiDensity: { type: "string", enum: ["compact", "standard", "detailed"] },
          uiLocale: { type: "string", enum: ["zh-CN", "en-US"] },
          briefCharLimit: { type: "number" },
          bypassArmorForAdvisor: { type: "boolean" },
          blockerCrossCheck: { type: "boolean" },
          sessionId: { type: "string" },
        },
      },
      _meta: { ui: { visibility: ["app"] } },
    },
    {
      name: "app_manage_provider",
      title: "管理外部 API 模型",
      description: "保存、删除、测试、拉取模型或导入供应商插件 JSON（密钥隔离存储在 secrets.json）。",
      inputSchema: {
        type: "object",
        required: ["action"],
        properties: {
          action: { type: "string", enum: ["save", "delete", "test", "probe", "fetch_models", "switch_model", "import_plugin", "remove_plugin"] },
          id: { type: "string" },
          label: { type: "string" },
          protocol: { type: "string", enum: ["openai", "anthropic", "gemini"] },
          baseUrl: { type: "string" },
          modelId: { type: "string" },
          availableModels: { type: "array", items: { type: "string" } },
          apiKey: { type: "string" },
          effort: { type: "string", enum: ["auto", "low", "medium", "high"] },
          autoSelect: { type: "boolean" },
          pluginJson: { type: "string" },
        },
      },
      _meta: { ui: { visibility: ["app"] } },
    },
    {
      name: "app_control",
      title: "控制会诊状态",
      description: "供面板 UI 发送暂停、重置、插话纠偏或切换会话操作。",
      inputSchema: {
        type: "object",
        required: ["control"],
        properties: {
          control: {
            type: "string",
            enum: ["pause", "reset", "interject", "clear_interjection", "dismiss_reset_hint", "select_session"],
          },
          sessionId: { type: "string" },
          text: { type: "string" },
        },
      },
      _meta: { ui: { visibility: ["app"] } },
    },
    {
      name: "app_manage_profiles",
      title: "管理提示词预设与辩论开关",
      description: "供面板 UI 切换预设模式、自动保存 5 项辩论开关与自定义维度、手动保存自定义提示词或初始化默认设置。",
      inputSchema: {
        type: "object",
        required: ["action"],
        properties: {
          action: {
            type: "string",
            enum: ["get", "select_mode", "update_switches", "update_roles", "save_prompt", "reset_current", "reset_all"],
          },
          modeId: { type: "string" },
          switches: { type: "object" },
          customRoles: { type: "array", items: { type: "string" } },
          promptText: { type: "string" },
          sessionId: { type: "string" },
        },
      },
      _meta: { ui: { visibility: ["app"] } },
    },
  ];
}

export function summarizeSnapshotForModel(snapshot, extra = {}) {
  const { config, session } = snapshot;
  const seatSummary = (config.selectedSeats || [])
    .map((s) => formatSeatLabel(s, config.externalProviders))
    .join(" + ");
  const cadLabel = config.cadence === "step_manual" ? "手动逐轮" : `自动多轮(上限${config.maxAutoRounds || 6}轮)`;
  const lines = [
    `[圆桌顾问状态] 档位=${config.mode} | 推进=${cadLabel} | 参会席位=${seatSummary || config.selectedModel} | 简报上限=${config.briefCharLimit}字 | 模型缓存=${config.nativeModelsCacheFresh ? "有效(24h)" : "待校准"} | 面板=${config.uiDensity}`,
    `[当前会话] id=${session.sessionId} | 状态=${session.phase} | 轮次=${session.roundCount} | 原生=${session.claudeReplies} | 外部=${session.externalReplies || 0} | 估算=~${(session.estClaudeTokens || 0) + (session.estExternalTokens || 0)} tok`,
  ];
  if (session.resetHint && session.resetHint.needed) {
    lines.push(`[跨阶段提示] resetSuggested=true，${session.resetHint.reason}`);
  }
  if (Array.isArray(extra.blindBriefMissing) && extra.blindBriefMissing.length > 0) {
    lines.push(`[盲构分栏提示] 缺栏：${extra.blindBriefMissing.join(" / ")}（建议按 [目标][硬约束][实测事实][待解问题] 补齐）`);
  }
  if (session.workerName) {
    lines.push(`[后台顾问实例] ${session.workerName} (resetRequested=${Boolean(session.resetRequested)})`);
  }
  if (extra.abortedByOff) {
    lines.push(`[控制信号] abortedByOff=true，档位已切换为关闭，请立刻停止继续讨论`);
  } else if (session.pauseRequested) {
    lines.push(`[控制信号] pauseRequested=true，请立即收口并输出最终方案`);
  }
  if (session.modelChangedPending) {
    lines.push(`[控制信号] modelChangedPending=true，用户在讨论中调整了顾问席位，收口或重开后生效`);
  }
  const interjections = Array.isArray(extra.pendingUserInterjection)
    ? extra.pendingUserInterjection
    : session.pendingUserInterjection || [];
  if (interjections.length > 0) {
    lines.push(`[用户插话约束] ${interjections.join(" ; ")}`);
  }
  if (extra.verdict) {
    lines.push(`[判定门卫] status=${extra.verdict.status} | canShortCircuit=${Boolean(extra.verdict.canShortCircuit)} | openBlockers=${extra.verdict.openBlockers.length} | ${extra.verdict.reason}`);
  }
  if (extra.crossCheck) {
    lines.push(`[交叉复核] ${summarizeCrossCheckDecision(extra.crossCheck)}`);
  }
  if (snapshot.promptProfiles) {
    const pp = snapshot.promptProfiles;
    const sw = pp.switches || {};
    lines.push(
      `[策略模式] mode=${pp.activeMode}(base=${pp.basePresetId}, 推荐${pp.recommendedSeats}席) | 匿名=${sw.anonymousCrossExam !== false} | 互辩=${sw.debateRoundMode || "conditional"} | 分工=${sw.roleDivisionMode || "off"} | 定向补充=${Boolean(sw.allowFreeSpeech)} | 主模型参与=${Boolean(sw.coordinatorParticipates)}`
    );
  }
  if (extra.note) lines.push(extra.note);
  return lines.join("\n");
}

export function makeToolError(text, extraStructured = {}) {
  return { isError: true, content: [{ type: "text", text }], structuredContent: extraStructured };
}

export async function handleManageProvider(store, args) {
  const action = String(args.action || "").trim();
  if (action === "save") {
    const res = await store.saveExternalProvider(args);
    if (!res.ok) return makeToolError(res.error);
    return {
      content: [{ type: "text", text: `已保存外部模型：${res.provider.label} (${res.provider.protocol})` }],
      structuredContent: res.snapshot,
    };
  }
  if (action === "delete") {
    const res = await store.deleteExternalProvider(args.id);
    if (!res.ok) return makeToolError(res.error);
    return { content: [{ type: "text", text: "已移除外部模型" }], structuredContent: res.snapshot };
  }
  if (action === "test" || action === "probe") {
    let provider = null;
    let apiKey = typeof args.apiKey === "string" ? args.apiKey.trim() : "";
    if (args.id) {
      const auth = store.getExternalProviderAuth(args.id);
      if (auth) {
        const pick = (v, fb) => (typeof v === "string" && v.trim() ? v.trim() : fb);
        provider = {
          ...auth.provider,
          label: pick(args.label, auth.provider.label),
          protocol: pick(args.protocol, auth.provider.protocol),
          baseUrl: pick(args.baseUrl, auth.provider.baseUrl),
          modelId: pick(args.modelId, auth.provider.modelId),
          effort: pick(args.effort, auth.provider.effort),
        };
        if (!apiKey) apiKey = auth.apiKey;
      }
    }
    if (!provider) {
      provider = {
        id: "test",
        label: args.label || args.modelId || "测试模型",
        protocol: args.protocol || "openai",
        baseUrl: args.baseUrl,
        modelId: args.modelId,
        effort: args.effort || "auto",
      };
    }
    try {
      if (action === "probe") {
        const res = await probeExternalProvider({ provider, apiKey });
        return { content: [{ type: "text", text: formatProbeSummary(res) }], structuredContent: res };
      }
      const res = await testExternalProvider({ provider, apiKey });
      return {
        content: [{ type: "text", text: `连接成功 (${res.latencyMs}ms)：${res.preview}` }],
        structuredContent: { ok: true, latencyMs: res.latencyMs, preview: res.preview },
      };
    } catch (err) {
      return makeToolError(err instanceof Error ? err.message : String(err));
    }
  }
  if (action === "fetch_models") {
    let apiKey = typeof args.apiKey === "string" ? args.apiKey.trim() : "";
    let protocol = args.protocol || "openai";
    let baseUrl = args.baseUrl;
    if (args.id) {
      const auth = store.getExternalProviderAuth(args.id);
      if (auth) {
        if (!apiKey) apiKey = auth.apiKey;
        if (!baseUrl) baseUrl = auth.provider.baseUrl;
        if (!args.protocol) protocol = auth.provider.protocol;
      }
    }
    try {
      const res = await fetchProviderModels({ protocol, baseUrl, apiKey });
      let snap = null;
      if (args.id) {
        const saved = await store.setExternalProviderModels(args.id, res.models);
        if (saved.ok) snap = saved.snapshot;
      }
      return {
        content: [{ type: "text", text: `已获取 ${res.models.length} 个可用模型` }],
        structuredContent: { ...(snap || {}), ok: true, fetchedModels: res.models },
      };
    } catch (err) {
      return makeToolError(err instanceof Error ? err.message : String(err));
    }
  }
  if (action === "switch_model") {
    const res = await store.switchExternalModel(args.id, args.modelId, args.effort);
    if (!res.ok) return makeToolError(res.error);
    return {
      content: [{ type: "text", text: `已更新 ${res.provider.label}：${res.provider.modelId}（强度：${res.provider.effort || "auto"}）` }],
      structuredContent: res.snapshot,
    };
  }
  if (action === "import_plugin") {
    const res = await store.importProviderPlugins(args.pluginJson || "");
    if (!res.ok) return makeToolError(res.error);
    return {
      content: [{ type: "text", text: `已导入 ${res.imported.length} 个供应商插件：${res.imported.map((p) => p.label).join(" / ")}` }],
      structuredContent: res.snapshot,
    };
  }
  if (action === "remove_plugin") {
    const res = await store.removeProviderPlugin(args.id);
    if (!res.ok) return makeToolError(res.error);
    return { content: [{ type: "text", text: "已移除自定义供应商插件" }], structuredContent: res.snapshot };
  }
  return makeToolError(`未知外部模型操作: ${action}`);
}

export async function handleManageProfiles(profileStore, store, args) {
  const action = String(args.action || "").trim();
  const snapWith = (ppSnap, note = "") => {
    const baseSnap = { ...store.getSnapshot(args.sessionId), promptProfiles: ppSnap };
    return {
      content: [{ type: "text", text: summarizeSnapshotForModel(baseSnap, note ? { note } : {}) }],
      structuredContent: baseSnap,
    };
  };
  if (action === "get") return snapWith(profileStore.getSnapshot());
  if (action === "select_mode") {
    const res = await profileStore.selectMode(String(args.modeId || "").trim());
    if (!res.ok) return makeToolError(res.error);
    return snapWith(res.snapshot, `已切换提示词模式：${res.snapshot.activeMode}`);
  }
  if (action === "update_switches") {
    const res = await profileStore.updateSwitches(args.switches);
    if (!res.ok) return makeToolError(res.error);
    return snapWith(res.snapshot, res.autoSwitchedToCustom ? "开关偏离默认，已自动切至自定义模式" : "已自动保存辩论开关");
  }
  if (action === "update_roles") {
    const res = await profileStore.updateCustomRoles(args.customRoles);
    if (!res.ok) return makeToolError(res.error);
    return snapWith(res.snapshot, "已自动保存自定义角色维度");
  }
  if (action === "save_prompt") {
    const res = await profileStore.savePrompt(args.promptText);
    if (!res.ok) return makeToolError(res.error);
    return snapWith(res.snapshot, "已保存自定义提示词");
  }
  if (action === "reset_current") {
    const res = await profileStore.resetCurrent();
    if (!res.ok) return makeToolError(res.error);
    return snapWith(res.snapshot, "已恢复当前模式默认设置");
  }
  if (action === "reset_all") {
    const res = await profileStore.resetAll();
    if (!res.ok) return makeToolError(res.error);
    return snapWith(res.snapshot, "已初始化全部提示词与开关（旧配置已备份）");
  }
  return makeToolError(`未知提示词管理操作: ${action}`);
}

export async function handleCallExternal(store, args, profileStore = null) {
  const snap = store.getSnapshot(args.sessionId);
  const prompt = typeof args.prompt === "string" ? args.prompt.trim() : "";
  if (!prompt) return makeToolError("call_external 需要非空 prompt");

  const targetIds = Array.isArray(args.seatIds) && args.seatIds.length > 0
    ? args.seatIds.map((s) => parseSeatId(s)).filter((p) => p.kind === "external").map((p) => p.value)
    : (snap.config.selectedSeats || []).map((s) => parseSeatId(s)).filter((p) => p.kind === "external").map((p) => p.value);

  if (targetIds.length === 0) return makeToolError("当前未勾选任何外部 API 模型席位");

  const explicitSys = typeof args.systemPrompt === "string" && args.systemPrompt.trim() ? args.systemPrompt.trim() : "";
  const totalSeats = Math.max(targetIds.length, (snap.config.selectedSeats || []).length);
  const nativeOffset = Math.max(0, totalSeats - targetIds.length);
  const sid = snap.activeSessionId;
  const maxPrevHistoryLen = args.resetHistory
    ? 0
    : Math.max(0, ...targetIds.map((extId) => store.getExternalHistory(sid, extId).length));
  const roundNumber = Math.floor(maxPrevHistoryLen / 2) + 1;

  const results = await Promise.allSettled(
    targetIds.map(async (extId, idx) => {
      const auth = store.getExternalProviderAuth(extId);
      if (!auth) throw new Error(`未找到外部模型 ${extId}`);
      const prevMsgs = args.resetHistory ? [] : store.getExternalHistory(sid, extId);
      const sysPrompt =
        explicitSys ||
        (profileStore
          ? profileStore.composeExternalSystemPrompt({ seatCount: totalSeats, seatIndex: nativeOffset + idx })
          : ADVISOR_EXTERNAL_PROMPT);
      const callRes = await callExternalAdvisor({
        provider: auth.provider,
        apiKey: auth.apiKey,
        systemPrompt: sysPrompt,
        messages: [...prevMsgs, { role: "user", content: prompt }],
      });
      await store.recordExternalTurn({
        sessionId: sid,
        provider: auth.provider,
        prompt,
        replyText: callRes.text,
        usage: callRes.usage,
        resetHistory: Boolean(args.resetHistory),
      });
      return { provider: auth.provider, ...callRes };
    })
  );

  const latestSnap = store.getSnapshot(sid);
  const blocks = [];
  let okCount = 0;
  for (let i = 0; i < results.length; i += 1) {
    const r = results[i];
    if (r.status === "fulfilled") {
      okCount += 1;
      const { provider, text, latencyMs, usage } = r.value;
      blocks.push(`### [${provider.label} (${provider.modelId}) · ${latencyMs}ms · ~${usage.totalTokens} tok]\n${text}`);
    } else {
      blocks.push(`### [外部席位 ${targetIds[i]} 失败]\n${r.reason instanceof Error ? r.reason.message : String(r.reason)}`);
    }
  }
  if (okCount === 0) return makeToolError(blocks.join("\n\n"), latestSnap);
  const verdictEntries = results
    .filter((r) => r.status === "fulfilled")
    .map((r) => ({ seatId: `ext:${r.value.provider.id}`, label: r.value.provider.label, text: r.value.text }));
  const verdict = evaluateRoundVerdicts({ roundNumber, entries: verdictEntries });
  const crossCheckParams = {
    enabled: Boolean(latestSnap.config.blockerCrossCheck),
    seatCount: Math.max(verdictEntries.length, (latestSnap.config.selectedSeats || []).length),
    roundNumber,
    entries: verdictEntries,
    hasOpenBlockers: verdict.openBlockers.length > 0,
    extractFindingsFn: extractTaggedFindings,
    redactFn: redactSecretText,
  };
  const crossCheckDecision = evaluateBlockerCrossCheck(crossCheckParams);
  const crossCheckPrompt = crossCheckDecision.trigger ? buildBlockerCrossCheckPrompt(crossCheckParams) : null;
  const crossCheck = { ...crossCheckDecision, prompt: crossCheckPrompt };
  const extraText = crossCheckPrompt ? `\n\n${crossCheckPrompt}` : "";
  return {
    content: [{ type: "text", text: `${summarizeSnapshotForModel(latestSnap, { note: `外部并发完成 (${okCount}/${results.length})`, verdict, crossCheck })}\n\n${blocks.join("\n\n")}${extraText}` }],
    structuredContent: { ...latestSnap, verdict, crossCheck },
  };
}
