/**
 * Self-contained SEP-1865 MCP App HTML for the "圆桌顾问" side-pane.
 * Syncs compact/standard/detailed density, 2-stage model family -> effort picker,
 * external API-key providers, and multi-model roundtable streams.
 */
import { PANEL_PROFILES_CSS, PANEL_PROFILES_HTML, PANEL_PROFILES_JS } from "./panel-profiles-ui.mjs";
import { PANEL_RENDER_JS } from "./panel-render.mjs";
import { PANEL_BODY, PANEL_CSS, PANEL_HELPER_JS } from "./panel-styles.mjs";
import { UI_I18N_RUNTIME_JS } from "./ui-i18n.mjs";

const PANEL_SCRIPT = `
(() => {
  let rpcSeq = 1;
  const pending = new Map();
  let hostCapabilities = {};
  let currentState = null;
  let pollTimer = null;
  let toastTimer = null;
  let activeFamily = "";
  let activeExtId = "";
  let providerOpen = false;
  let importOpen = false;
  let editingProviderId = "";
  let formModels = [];
  let autoFetchTimer = null;
  let lastAutoFetchSig = "";
  const famEffortMem = {};

  const $ = (id) => document.getElementById(id);
  ${UI_I18N_RUNTIME_JS}
  const getLoc = () => normLocale(currentState?.config?.uiLocale);
  const tt = (k, fb) => uiT(getLoc(), k, fb);
  const PHASE_MAP = {
    IDLE: ["待命中", ""],
    AWAITING_APPROVAL: ["等待确认简报", "awaiting"],
    DEBATING: ["会诊讨论中", "debating"],
    ROUND_PAUSED: ["本轮待推进", "awaiting"],
    PAUSING: ["正在暂停收口", "pausing"],
    SLEEPING: ["休眠待命 · 0消耗", "sleeping"],
    ERROR: ["模型或额度异常", "error"],
  };
  const MODE_DESC = {
    off: "已关闭：完全静默，全程仅主模型推进，0 外部/Claude 消耗。",
    guided: "询问把关：高杠杆节点先亮简报等你点头，关键分叉由你拍板。",
    auto: "自动会诊：高杠杆节点自动拉起参会席位自由讨论至共识。",
  };

  function postRpc(payload) { window.parent.postMessage(payload, "*"); }
  function rpcRequest(method, params) {
    const id = rpcSeq++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      postRpc({ jsonrpc: "2.0", id, method, params });
      setTimeout(() => {
        if (pending.has(id)) { pending.delete(id); reject(new Error("RPC timeout: " + method)); }
      }, 20000);
    });
  }
  function rpcNotify(method, params) { postRpc({ jsonrpc: "2.0", method, params: params || {} }); }
  ${PANEL_HELPER_JS}
  ${PANEL_RENDER_JS}
  ${PANEL_PROFILES_JS}

  function showToast(msg, isErr = false) {
    const bar = $("toast-bar");
    bar.textContent = msg || "";
    bar.className = isErr ? "toast err" : "toast";
    if (toastTimer) clearTimeout(toastTimer);
    if (msg) toastTimer = setTimeout(() => { bar.textContent = ""; }, 4500);
  }

  async function callServerTool(name, args) {
    const res = await rpcRequest("tools/call", { name, arguments: args || {} });
    if (res && res.structuredContent && res.structuredContent.config) renderState(res.structuredContent);
    if (res && res.isError) {
      const txt = (res.content && res.content[0] && res.content[0].text) || tt("toastOpFail");
      showToast(txt, true);
    }
    return res;
  }

  async function sendChatMessage(text) {
    if (!hostCapabilities.message) {
      showToast(tt("toastNoHostMsg"), true);
      return false;
    }
    try {
      await rpcRequest("ui/message", { role: "user", content: { type: "text", text } });
      return true;
    } catch {
      try {
        await rpcRequest("ui/message", { role: "user", content: [{ type: "text", text }] });
        return true;
      } catch (err) {
        showToast(tt("toastSendFailPrefix") + (err && err.message ? err.message : "denied"), true);
        return false;
      }
    }
  }

  function updatePolling(phase) {
    const active = phase === "DEBATING" || phase === "PAUSING";
    if (active && !pollTimer) {
      pollTimer = setInterval(() => {
        if (!document.hidden) callServerTool("app_get_state", {}).catch(() => {});
      }, 2500);
    } else if (!active && pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function renderList(el, wrap, items) {
    el.innerHTML = "";
    const arr = Array.isArray(items) ? items.filter(Boolean) : [];
    if (arr.length === 0) { wrap.classList.add("hidden"); return; }
    wrap.classList.remove("hidden");
    for (const item of arr) {
      const li = document.createElement("li");
      li.textContent = item;
      el.appendChild(li);
    }
  }

  function renderState(snapshot) {
    if (!snapshot || !snapshot.config || !snapshot.session) return;
    currentState = snapshot;
    const { config, session, sessions } = snapshot;
    const loc = normLocale(config.uiLocale);
    applyPanelLocale(loc);
    const density = config.uiDensity || "standard";
    const isCompact = density === "compact";

    const [, pCls] = PHASE_MAP[session.phase] || PHASE_MAP.IDLE;
    const phKey = PHASE_MAP[session.phase] ? session.phase : "IDLE";
    const badge = $("phase-badge");
    badge.textContent = uiT(loc, "panelPhase" + phKey, uiT(loc, "phase" + phKey));
    badge.className = "badge" + (pCls ? " " + pCls : "");

    $("topic-line").classList.toggle("hidden", isCompact);
    $("topic-line").textContent = session.topicSummary
      ? uiT(loc, "topicPrefix") + session.topicSummary
      : uiT(loc, "topicEmpty");

    for (const btn of $("mode-seg").querySelectorAll("button")) { const on = btn.dataset.mode === config.mode; btn.classList.toggle("active", on); btn.setAttribute("aria-pressed", on ? "true" : "false"); }
    $("cadence-seg").classList.toggle("hidden", isCompact);
    for (const btn of $("cadence-seg").querySelectorAll("button")) { const on = btn.dataset.cadence === (config.cadence || "auto_consensus"); btn.classList.toggle("active", on); btn.setAttribute("aria-pressed", on ? "true" : "false"); }
    $("mode-hint").classList.toggle("hidden", isCompact);
    $("mode-hint").textContent = uiT(loc, config.mode === "off" ? "panelModeDescOff" : config.mode === "auto" ? "panelModeDescAuto" : "panelModeDescGuided");
    for (const btn of $("density-seg").querySelectorAll("button")) { const on = btn.dataset.density === density; btn.classList.toggle("active", on); btn.setAttribute("aria-pressed", on ? "true" : "false"); }

    const groups = groupFamilies(config.knownClaudeModels || []);
    const seats = Array.isArray(config.selectedSeats) ? config.selectedSeats : [];
    const extProviders = Array.isArray(config.externalProviders) ? config.externalProviders : [];
    const chips = $("seats-chips");
    renderSeatChips(chips, groups, seats, extProviders, famEffortMem, activeFamily, activeExtId, providerOpen, editingProviderId, isCompact, loc);

    $("toggle-provider-btn").classList.toggle("hidden", isCompact);
    if (isCompact) { providerOpen = false; importOpen = false; activeExtId = ""; }
    $("toggle-provider-btn").setAttribute("aria-expanded", (!isCompact && providerOpen) ? "true" : "false");
    $("prov-imp-tgl").setAttribute("aria-expanded", importOpen ? "true" : "false");
    syncPresetSelect($("prov-preset"), config.providerPresets || [], loc);
    $("prov-imp-fold").classList.toggle("open", importOpen);
    $("prov-imp-fold").setAttribute("aria-hidden", importOpen ? "false" : "true");
    $("provider-fold").classList.toggle("open", !isCompact && providerOpen);
    $("provider-fold").setAttribute("aria-hidden", (!isCompact && providerOpen) ? "false" : "true");

    const activeGrp = groups.find((g) => g.family === activeFamily);
    const activeExt = !activeGrp && activeExtId ? extProviders.find((p) => p.id === activeExtId) : null;
    renderEffortFold($("effort-fold"), $("effort-bar"), chips, activeGrp, activeExt, activeExt ? resolveExtList(activeExt, config.providerPresets || []) : [], seats, loc);

    $("metrics-grid").classList.toggle("hidden", isCompact); $("interject-row").classList.toggle("hidden", isCompact); $("btn-pause").classList.toggle("hidden", isCompact);
    for (const b of $("brief-limit-seg").querySelectorAll("button")) { const on = Number(b.dataset.limit) === Number(config.briefCharLimit || 1800); b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
    const rh = session.resetHint || {}; $("reset-hint-bar").classList.toggle("hidden", isCompact || !rh.needed); if (rh.needed) $("reset-hint-text").textContent = "💡 " + (rh.reason || uiT(loc, "resetHintDefault"));
    renderInterjectChips($("interject-chips"), isCompact ? [] : session.pendingUserInterjection, () => callServerTool("app_control", { control: "clear_interjection", sessionId: currentState?.activeSessionId || "default" }).catch(() => {}), loc);
    $("m-rounds").textContent = String(session.roundCount || 0);
    $("m-claude").textContent = (session.claudeReplies || 0) + "/" + (session.externalReplies || 0);
    $("m-chars").textContent = String(session.totalChars || 0);
    $("m-tokens").textContent = "~" + String((session.estClaudeTokens || 0) + (session.estExternalTokens || 0));
    $("btn-pause").disabled = session.phase !== "DEBATING";
    $("round-actions-row").classList.toggle("hidden", isCompact || (session.phase !== "ROUND_PAUSED" && session.phase !== "SLEEPING"));
    $("btn-auto-cons").classList.toggle("hidden", session.phase !== "ROUND_PAUSED");
    $("btn-evaluate").textContent = seats.length > 1 ? uiT(loc, "evalMultiPrefix") + seats.length + uiT(loc, "evalMultiSuffix") : uiT(loc, "evalSinglePrefix") + parseFam(seatLabel(seats[0] || config.selectedModel, extProviders)).family + uiT(loc, "evalSingleSuffix");

    const errBox = $("error-box");
    if (session.phase === "ERROR" && session.lastError) {
      errBox.textContent = uiT(loc, "errorPrefix") + session.lastError;
      errBox.classList.remove("hidden");
    } else {
      errBox.classList.add("hidden");
    }

    const conclCard = $("conclusion-card");
    const hasConcl = Boolean(session.conclusion && (session.conclusion.summary || (session.conclusion.blindSpots && session.conclusion.blindSpots.length) || (session.conclusion.pendingDecisions && session.conclusion.pendingDecisions.length)));
    if (isCompact || !hasConcl) {
      conclCard.classList.add("hidden");
    } else {
      conclCard.classList.remove("hidden");
      $("conclusion-summary").textContent = session.conclusion.summary || uiT(loc, "conclEmptyPanel");
      renderList($("blindspots-list"), $("blindspots-wrap"), session.conclusion.blindSpots);
      renderList($("decisions-list"), $("decisions-wrap"), session.conclusion.pendingDecisions);
    }

    renderStreamSection($("stream-card"), density, config, session, sessions, snapshot.activeSessionId, loc);
    renderProfilesSection(snapshot.promptProfiles, isCompact, loc);
    updatePolling(session.phase);
  }

  window.addEventListener("message", (event) => {
    if (event.source && event.source !== window.parent) return;
    const data = event.data;
    if (!data || typeof data !== "object" || data.jsonrpc !== "2.0") return;
    if (data.id !== undefined && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(data.error.message || "RPC error"));
      else resolve(data.result);
      return;
    }
    if (data.id !== undefined && (data.method === "ping" || data.method === "ui/resource-teardown")) {
      postRpc({ jsonrpc: "2.0", id: data.id, result: {} });
      return;
    }
    if (data.method === "ui/notifications/tool-result" && data.params && data.params.structuredContent) renderState(data.params.structuredContent);
    else if (data.method === "ui/notifications/host-context-changed" && data.params) applyHostContext(data.params);
  });

  $("mode-seg").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-mode]");
    if (btn) callServerTool("app_set_config", { mode: btn.dataset.mode }).then(() => showToast(tt("toastModeSwitched"))).catch(() => {});
  });
  $("lang-toggle-btn").addEventListener("click", () => {
    const next = getLoc() === "en-US" ? "zh-CN" : "en-US";
    callServerTool("app_set_config", { uiLocale: next }).then(() => showToast(uiT(next, "toastLocaleSwitched"))).catch(() => {});
  });
  $("cadence-seg").addEventListener("click", (e) => { const btn = e.target.closest("button[data-cadence]"); if (btn) callServerTool("app_set_config", { cadence: btn.dataset.cadence }).then(() => showToast(tt(btn.dataset.cadence === "step_manual" ? "toastCadStep" : "toastCadAuto"))).catch(() => {}); });
  $("brief-limit-seg").addEventListener("click", (e) => { const btn = e.target.closest("button[data-limit]"); if (btn) callServerTool("app_set_config", { briefCharLimit: Number(btn.dataset.limit) }).then(() => showToast(tt("toastBriefPrefix") + btn.dataset.limit + tt("toastBriefSuffix"))).catch(() => {}); });
  $("btn-reset-now").addEventListener("click", () => callServerTool("app_control", { control: "reset", sessionId: currentState?.activeSessionId || "default" }).then(() => showToast(tt("toastResetMarked"))).catch(() => {}));
  $("btn-reset-dismiss").addEventListener("click", () => callServerTool("app_control", { control: "dismiss_reset_hint", sessionId: currentState?.activeSessionId || "default" }).catch(() => {}));
  $("density-seg").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-density]");
    if (btn) callServerTool("app_set_config", { uiDensity: btn.dataset.density }).catch(() => {});
  });
  $("seats-chips").addEventListener("click", (e) => {
    const seats = currentState?.config?.selectedSeats || [];
    const groups = groupFamilies(currentState?.config?.knownClaudeModels || []);

    const togFam = e.target.closest("button[data-fam-toggle]");
    if (togFam) {
      const fam = togFam.dataset.famToggle;
      const grp = groups.find((g) => g.family === fam);
      if (!grp) return;
      const famIds = new Set(grp.variants.map((v) => "native:" + v.model));
      const isOn = seats.some((s) => famIds.has(s));
      const next = isOn ? seats.filter((s) => !famIds.has(s)) : [...seats, "native:" + (famEffortMem[fam] || togFam.dataset.def)];
      if (next.length === 0) return showToast(tt("toastMinSeat"), true);
      if (isOn && activeFamily === fam) activeFamily = "";
      if (currentState?.config) { currentState.config.selectedSeats = next; renderState(currentState); }
      callServerTool("app_set_config", { selectedSeats: next }).catch(() => {});
      return;
    }

    const effFam = e.target.closest("button[data-fam-eff]");
    if (effFam) {
      const fam = effFam.dataset.famEff;
      activeExtId = "";
      activeFamily = activeFamily === fam ? "" : fam;
      if (currentState) renderState(currentState);
      return;
    }

    const togExt = e.target.closest("button[data-ext-toggle]");
    if (togExt) {
      const sid = "ext:" + togExt.dataset.extToggle;
      const next = seats.includes(sid) ? seats.filter((s) => s !== sid) : [...seats, sid];
      if (next.length === 0) return showToast(tt("toastMinSeat"), true);
      if (currentState?.config) { currentState.config.selectedSeats = next; renderState(currentState); }
      callServerTool("app_set_config", { selectedSeats: next }).catch(() => {});
      return;
    }

    const editExt = e.target.closest("button[data-ext-edit]");
    if (editExt) {
      const id = editExt.dataset.extEdit;
      activeFamily = "";
      activeExtId = activeExtId === id ? "" : id;
      if (currentState) renderState(currentState);
    }
  });
  $("effort-bar").addEventListener("change", (e) => {
    const sel = e.target && e.target.id === "ext-mod-sel" ? e.target : null;
    if (!sel || !sel.value) return;
    callServerTool("app_manage_provider", { action: "switch_model", id: sel.dataset.extId, modelId: sel.value }).then(() => showToast(tt("toastModelSwitched") + sel.value)).catch(() => {});
  });
  $("effort-bar").addEventListener("click", (e) => {
    const extEff = e.target.closest("button[data-ext-eff]");
    if (extEff) {
      const id = extEff.dataset.extId, eff = extEff.dataset.extEff;
      callServerTool("app_manage_provider", { action: "switch_model", id, effort: eff }).then(() => showToast(tt("toastEffortSwitched") + (eff === "auto" ? tt("effortDefault") : eff))).catch(() => {});
      return;
    }
    const extFet = e.target.closest("button[data-ext-fetch]");
    if (extFet) {
      showToast(tt("toastFetchingLatest"));
      callServerTool("app_manage_provider", { action: "fetch_models", id: extFet.dataset.extFetch }).then((res) => { if (res && !res.isError) showToast(res.content?.[0]?.text || "已刷新模型列表"); }).catch(() => {});
      return;
    }
    const extCfg = e.target.closest("button[data-ext-cfg]");
    if (extCfg) {
      const id = extCfg.dataset.extCfg;
      const p = (currentState?.config?.externalProviders || []).find((x) => x.id === id);
      if (p) {
        activeExtId = ""; editingProviderId = id; providerOpen = true;
        $("prov-label").value = p.label || ""; $("prov-proto").value = p.protocol || "openai";
        $("prov-url").value = p.baseUrl || ""; $("prov-mid").value = p.modelId || "";
        formModels = resolveExtList(p, currentState?.config?.providerPresets || []);
        syncDatalist($("prov-m-pick"), formModels, p.modelId || "", false, getLoc());
        $("prov-eff").value = p.effort || "auto"; $("prov-key").value = ""; $("prov-del").classList.remove("hidden");
        if (currentState) renderState(currentState);
      }
      return;
    }
    const seats = currentState?.config?.selectedSeats || [];
    const groups = groupFamilies(currentState?.config?.knownClaudeModels || []);
    const mBtn = e.target.closest("button[data-mod]");
    if (!mBtn) return;
    const mod = mBtn.dataset.mod;
    const fam = parseFam(mod).family;
    famEffortMem[fam] = mod;
    const grp = groups.find((g) => g.family === fam);
    const famIds = new Set((grp?.variants || []).map((v) => "native:" + v.model));
    const next = [...seats.filter((s) => !famIds.has(s)), "native:" + mod];
    activeFamily = "";
    if (currentState?.config) { currentState.config.selectedSeats = next; renderState(currentState); }
    callServerTool("app_set_config", { selectedSeats: next }).then(() => showToast(tt("toastNativeEffSwitched") + mod)).catch(() => {});
  });
  function applyPanelPreset(presetId, forceMid) {
    const p = (currentState?.config?.providerPresets || []).find((x) => x.id === presetId);
    if (!p) return;
    if (p.id !== "custom") {
      $("prov-label").value = p.label || ""; $("prov-proto").value = p.protocol || "openai";
      $("prov-url").value = p.baseUrl || ""; if (forceMid) $("prov-mid").value = (p.models && p.models[0]) || "";
    } else {
      $("prov-label").value = ""; $("prov-url").value = ""; if (forceMid) $("prov-mid").value = "";
    }
    formModels = Array.isArray(p.models) ? [...p.models] : [];
    syncDatalist($("prov-m-pick"), formModels, $("prov-mid").value, false, getLoc());
    $("prov-key").placeholder = p.optionalKey ? tt("provKeyOptionalPh") : tt("provKeyPh");
  }
  function triggerPanelFetch(silentIfSame) {
    const proto = $("prov-proto").value, url = $("prov-url").value.trim(), key = $("prov-key").value.trim();
    if (!/^https?:\\/\\//i.test(url)) return;
    const sig = proto + "|" + url + "|" + key;
    if (silentIfSame && (key.length < 12 || sig === lastAutoFetchSig)) return;
    lastAutoFetchSig = sig;
    showToast(tt(silentIfSame ? "toastAutoFetch" : "toastManualFetch"));
    callServerTool("app_manage_provider", { action: "fetch_models", id: editingProviderId || undefined, protocol: proto, baseUrl: url, apiKey: key })
      .then((res) => {
        const list = res?.structuredContent?.fetchedModels;
        if (Array.isArray(list) && list.length > 0) {
          formModels = [...list];
          const oldMid = $("prov-mid").value.trim();
          const switched = !list.includes(oldMid);
          if (switched) $("prov-mid").value = list[0];
          syncDatalist($("prov-m-pick"), list, $("prov-mid").value, true, getLoc());
          showToast(getLoc() === "en-US" ? (switched && oldMid ? ("Fetched " + list.length + " models; " + oldMid + " unavailable, switched to " + list[0]) : ("Fetched " + list.length + " models")) : (switched && oldMid ? ("已获取 " + list.length + " 个模型；原默认 " + oldMid + " 不可用，已切换为 " + list[0]) : ("已获取 " + list.length + " 个模型，请从下拉列表选择")));
        }
      }).catch(() => {});
  }
  $("prov-m-pick").addEventListener("change", (e) => { if (e.target.value) $("prov-mid").value = e.target.value; });
  $("prov-preset").addEventListener("change", (e) => { lastAutoFetchSig = ""; applyPanelPreset(e.target.value, true); if ($("prov-key").value.trim().length >= 12) triggerPanelFetch(true); });
  $("prov-key").addEventListener("input", () => {
    if (autoFetchTimer) clearTimeout(autoFetchTimer);
    if ($("prov-key").value.trim().length < 12) return;
    autoFetchTimer = setTimeout(() => triggerPanelFetch(true), 700);
  });
  $("prov-imp-tgl").addEventListener("click", () => { importOpen = !importOpen; if (currentState) renderState(currentState); });
  $("prov-imp-btn").addEventListener("click", () => {
    const txt = $("prov-imp-txt").value.trim();
    if (!txt) return showToast(tt("toastPastePlugin"), true);
    callServerTool("app_manage_provider", { action: "import_plugin", pluginJson: txt })
      .then((res) => { if (res && !res.isError) { importOpen = false; $("prov-imp-txt").value = ""; if (currentState) renderState(currentState); showToast(res.content?.[0]?.text || "已导入插件"); } }).catch(() => {});
  });
  $("prov-fetch").addEventListener("click", () => triggerPanelFetch(false));
  $("toggle-provider-btn").addEventListener("click", () => {
    if (providerOpen && !editingProviderId) { providerOpen = false; importOpen = false; }
    else { editingProviderId = ""; providerOpen = true; syncPresetSelect($("prov-preset"), currentState?.config?.providerPresets || [], getLoc()); applyPanelPreset($("prov-preset").value || "deepseek", true); $("prov-key").value = ""; $("prov-del").classList.add("hidden"); }
    if (currentState) renderState(currentState);
  });
  $("prov-save").addEventListener("click", () => {
    callServerTool("app_manage_provider", {
      action: "save", id: editingProviderId || undefined, label: $("prov-label").value,
      protocol: $("prov-proto").value, baseUrl: $("prov-url").value, modelId: $("prov-mid").value,
      effort: $("prov-eff").value, apiKey: $("prov-key").value, availableModels: formModels,
    }).then((res) => { if (res && !res.isError) { $("prov-key").value = ""; providerOpen = false; editingProviderId = ""; if (currentState) renderState(currentState); showToast(tt("toastSavedProv")); } }).catch(() => {});
  });
  $("prov-test").addEventListener("click", () => {
    showToast(tt("toastTesting"));
    callServerTool("app_manage_provider", { action: "test", id: editingProviderId || undefined, label: $("prov-label").value, protocol: $("prov-proto").value, baseUrl: $("prov-url").value, modelId: $("prov-mid").value, effort: $("prov-eff").value, apiKey: $("prov-key").value })
      .then((res) => { if (res && !res.isError) showToast(res.content?.[0]?.text || tt("toastTestOk")); }).catch(() => {});
  });
  $("prov-probe").addEventListener("click", () => {
    showToast(tt("toastProbing"));
    callServerTool("app_manage_provider", { action: "probe", id: editingProviderId || undefined, label: $("prov-label").value, protocol: $("prov-proto").value, baseUrl: $("prov-url").value, modelId: $("prov-mid").value, effort: $("prov-eff").value, apiKey: $("prov-key").value })
      .then((res) => { if (res && !res.isError) showToast(res.content?.[0]?.text || tt("toastProbeDone")); }).catch(() => {});
  });
  $("prov-del").addEventListener("click", () => {
    if (!editingProviderId) return;
    callServerTool("app_manage_provider", { action: "delete", id: editingProviderId })
      .then((res) => { if (res && !res.isError) { providerOpen = false; editingProviderId = ""; if (currentState) renderState(currentState); showToast(tt("toastDeletedProv")); } }).catch(() => {});
  });
  $("btn-bypass").addEventListener("click", () => callServerTool("app_set_config", { bypassArmorForAdvisor: !(currentState?.config?.bypassArmorForAdvisor !== false) }).then(() => showToast(tt("toastBypassUpdated"))).catch(() => {}));
  $("btn-evaluate").addEventListener("click", async () => {
    const seats = currentState?.config?.selectedSeats || [], ext = currentState?.config?.externalProviders || [];
    if (await sendChatMessage("/council 请立即按照协议对当前核心任务唤起空白圆桌顾问（参会席位：" + seats.map((s) => seatLabel(s, ext)).join(" + ") + "，当前档位：" + (currentState?.config?.mode || "guided") + "）进行去偏评估并收敛方案。")) showToast(tt("toastEvalSent"));
  });
  $("btn-reset").addEventListener("click", () => callServerTool("app_control", { control: "reset", sessionId: currentState?.activeSessionId || "default" }).then(() => showToast(tt("toastResetMarked"))).catch(() => {}));
  $("btn-pause").addEventListener("click", () => callServerTool("app_control", { control: "pause", sessionId: currentState?.activeSessionId || "default" }).then(() => showToast(tt("toastPaused"))).catch(() => {}));
  $("btn-next-round").addEventListener("click", async () => {
    const extra = $("interject-input").value.trim();
    if (extra) {
      $("interject-input").value = "";
      await callServerTool("app_control", { control: "interject", sessionId: currentState?.activeSessionId || "default", text: extra });
    }
    if (await sendChatMessage("/council 请结合当前分歧" + (extra ? "与补充约束（" + extra + "）" : "") + "继续推进下一轮圆桌交锋。")) showToast(tt("toastNextSent"));
  });
  $("btn-auto-cons").addEventListener("click", async () => {
    await callServerTool("app_set_config", { cadence: "auto_consensus" });
    if (await sendChatMessage("/council 请转为自动多轮模式，继续交叉互辩直至所有顾问达成共识。")) showToast(tt("toastAutoConsSent"));
  });
  $("btn-interject").addEventListener("click", async () => {
    const txt = $("interject-input").value.trim();
    if (!txt) return;
    const res = await callServerTool("app_control", { control: "interject", sessionId: currentState?.activeSessionId || "default", text: txt });
    if (res && !res.isError) {
      $("interject-input").value = "";
      if (currentState?.session?.phase === "SLEEPING" && hostCapabilities.message) {
        await sendChatMessage("/council 我新增了约束，请带入当前休眠顾问继续讨论：" + txt);
        showToast(tt("toastInterjectNext"));
      } else showToast(tt("toastInterjectQueued"));
    }
  });
  $("btn-copy").addEventListener("click", async () => {
    const md = currentState?.session?.conclusion?.consensusMarkdown;
    if (!md) return showToast(tt("toastNoCopy"), true);
    try { await navigator.clipboard.writeText(md); showToast(tt("toastCopied")); } catch { showToast(tt("toastCopyFail"), true); }
  });
  $("btn-execute").addEventListener("click", async () => {
    const ok = await sendChatMessage("请严格按照刚才顾问圆桌达成的共识方案开始落地实施。");
    if (ok) showToast(tt("toastExecSent"));
  });
  $("session-select").addEventListener("change", (e) => {
    callServerTool("app_control", { control: "select_session", sessionId: e.target.value }).catch(() => {});
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (profilesOpen) { profilesOpen = false; if (currentState) renderState(currentState); $("prof-toggle-btn").focus(); return; }
    if (importOpen) { importOpen = false; if (currentState) renderState(currentState); $("prov-imp-tgl").focus(); return; }
    if (providerOpen) {
      const prevEdit = editingProviderId;
      providerOpen = false; editingProviderId = "";
      if (currentState) renderState(currentState);
      const t = prevEdit ? [...$("seats-chips").querySelectorAll("button[data-ext-edit]")].find((b) => b.dataset.extEdit === prevEdit) : $("toggle-provider-btn");
      if (t) t.focus();
      return;
    }
    if (activeFamily || activeExtId) {
      const pf = activeFamily, pe = activeExtId;
      activeFamily = ""; activeExtId = "";
      if (currentState) renderState(currentState);
      const t = pf
        ? [...$("seats-chips").querySelectorAll("button[data-fam-eff]")].find((b) => b.dataset.famEff === pf)
        : [...$("seats-chips").querySelectorAll("button[data-ext-edit]")].find((b) => b.dataset.extEdit === pe);
      if (t) t.focus();
    }
  });

  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => {
      const root = $("app-root");
      if (root) rpcNotify("ui/notifications/size-changed", { width: Math.ceil(root.scrollWidth), height: Math.ceil(root.scrollHeight + 24) });
    }).observe($("app-root"));
  }

  async function boot() {
    try {
      const initRes = await rpcRequest("ui/initialize", {
        protocolVersion: "2026-01-26", appInfo: { name: "agy-council", version: "0.6.0" }, appCapabilities: { availableDisplayModes: ["inline"] },
      });
      if (initRes) { hostCapabilities = initRes.hostCapabilities || {}; applyHostContext(initRes.hostContext); }
      if (!hostCapabilities.message) { $("btn-evaluate").classList.add("hidden"); $("btn-execute").classList.add("hidden"); }
      rpcNotify("ui/notifications/initialized", {});
      await callServerTool("app_get_state", {});
    } catch (err) {
      showToast("面板初始化中：" + (err?.message || "等待宿主"), true);
    }
  }
  bindProfilesEvents();
  boot();
})();
`;

export function renderPanelHtml() {
  const bodyWithProfiles = PANEL_BODY.replace(
    '<div class="card" id="metrics-card">',
    `${PANEL_PROFILES_HTML}\n  <div class="card" id="metrics-card">`
  );
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>圆桌顾问</title>
<style>${PANEL_CSS}\n${PANEL_PROFILES_CSS}</style>
</head>
<body>${bodyWithProfiles}<script>${PANEL_SCRIPT}</script></body>
</html>`;
}
