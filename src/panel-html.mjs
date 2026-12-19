/**
 * Self-contained SEP-1865 MCP App HTML for the "圆桌顾问" side-pane.
 * Syncs compact/standard/detailed density, 2-stage model family -> effort picker,
 * external API-key providers, and multi-model roundtable streams.
 */
import { PANEL_BODY, PANEL_CSS, PANEL_HELPER_JS } from "./panel-styles.mjs";

const PANEL_SCRIPT = `
(() => {
  let rpcSeq = 1;
  const pending = new Map();
  let hostCapabilities = {};
  let currentState = null;
  let pollTimer = null;
  let toastTimer = null;
  let activeFamily = "";
  let providerOpen = false;
  let importOpen = false;
  let editingProviderId = "";
  let formModels = [];
  const famEffortMem = {};

  const $ = (id) => document.getElementById(id);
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
      const txt = (res.content && res.content[0] && res.content[0].text) || "操作失败";
      showToast(txt, true);
    }
    return res;
  }

  async function sendChatMessage(text) {
    if (!hostCapabilities.message) {
      showToast("当前入口不支持直接发送对话，请在主聊天框输入 /council", true);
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
        showToast("发送消息失败：" + (err && err.message ? err.message : "被宿主拒绝"), true);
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
    const density = config.uiDensity || "standard";
    const isCompact = density === "compact";

    const [pLabel, pCls] = PHASE_MAP[session.phase] || PHASE_MAP.IDLE;
    const badge = $("phase-badge");
    badge.textContent = pLabel;
    badge.className = "badge" + (pCls ? " " + pCls : "");

    $("topic-line").classList.toggle("hidden", isCompact);
    $("topic-line").textContent = session.topicSummary
      ? "议题：" + session.topicSummary
      : "当前议题：尚未发起空白会诊";

    for (const btn of $("mode-seg").querySelectorAll("button")) btn.classList.toggle("active", btn.dataset.mode === config.mode);
    $("cadence-seg").classList.toggle("hidden", isCompact);
    for (const btn of $("cadence-seg").querySelectorAll("button")) btn.classList.toggle("active", btn.dataset.cadence === (config.cadence || "auto_consensus"));
    $("mode-hint").classList.toggle("hidden", isCompact);
    $("mode-hint").textContent = MODE_DESC[config.mode] || MODE_DESC.guided;
    for (const btn of $("density-seg").querySelectorAll("button")) btn.classList.toggle("active", btn.dataset.density === density);

    const groups = groupFamilies(config.knownClaudeModels || []);
    const seats = Array.isArray(config.selectedSeats) ? config.selectedSeats : [];
    const extProviders = Array.isArray(config.externalProviders) ? config.externalProviders : [];
    const chips = $("seats-chips");
    chips.innerHTML = "";

    for (const g of groups) {
      const selVar = g.variants.find((v) => seats.includes("native:" + v.model));
      if (selVar) famEffortMem[g.family] = selVar.model;
      const memModel = famEffortMem[g.family] || g.variants[g.variants.length - 1]?.model || "";
      const curEff = selVar ? selVar.effort : parseFam(memModel).effort;
      const wrap = document.createElement("div");
      wrap.className = "s-chip" + (selVar ? " on" : "");

      const mainBtn = document.createElement("button");
      mainBtn.type = "button";
      mainBtn.className = "c-main";
      mainBtn.dataset.famToggle = g.family;
      mainBtn.dataset.def = memModel;
      mainBtn.title = "点击开启或关闭该模型";
      const chk = document.createElement("span");
      chk.className = "c-check";
      chk.textContent = selVar ? "✓" : "○";
      const nm = document.createElement("span");
      nm.textContent = g.family.replace(/^Claude\\s+/i, "");
      mainBtn.appendChild(chk);
      mainBtn.appendChild(nm);

      const subBtn = document.createElement("button");
      subBtn.type = "button";
      subBtn.className = "c-sub" + (activeFamily === g.family ? " open" : "");
      subBtn.dataset.famEff = g.family;
      subBtn.title = "点击切换思考强度";
      const ef = document.createElement("span");
      ef.textContent = curEff;
      const car = document.createElement("span");
      car.className = "caret";
      car.textContent = "▾";
      subBtn.appendChild(ef);
      subBtn.appendChild(car);

      wrap.appendChild(mainBtn);
      wrap.appendChild(subBtn);
      chips.appendChild(wrap);
    }

    if (!isCompact) {
      for (const p of extProviders) {
        const isExtOn = seats.includes("ext:" + p.id);
        const wrap = document.createElement("div");
        wrap.className = "s-chip ext" + (isExtOn ? " on" : "");

        const mainBtn = document.createElement("button");
        mainBtn.type = "button";
        mainBtn.className = "c-main";
        mainBtn.dataset.extToggle = p.id;
        mainBtn.title = "点击开启或关闭参会";
        const chk = document.createElement("span");
        chk.className = "c-check";
        chk.textContent = isExtOn ? "✓" : "○";
        const nm = document.createElement("span");
        nm.textContent = p.label;
        mainBtn.appendChild(chk);
        mainBtn.appendChild(nm);

        const subBtn = document.createElement("button");
        subBtn.type = "button";
        subBtn.className = "c-sub" + (providerOpen && editingProviderId === p.id ? " open" : "");
        subBtn.dataset.extEdit = p.id;
        subBtn.title = "点击编辑模型与密钥";
        const tg = document.createElement("span");
        tg.textContent = p.effort && p.effort !== "auto" ? p.effort.toUpperCase() : "API";
        const car = document.createElement("span");
        car.className = "caret";
        car.textContent = "⚙";
        subBtn.appendChild(tg);
        subBtn.appendChild(car);

        wrap.appendChild(mainBtn);
        wrap.appendChild(subBtn);
        chips.appendChild(wrap);
      }
    }

    $("toggle-provider-btn").classList.toggle("hidden", isCompact);
    if (isCompact) { providerOpen = false; importOpen = false; }
    syncPresetSelect($("prov-preset"), config.providerPresets || []);
    $("prov-imp-fold").classList.toggle("open", importOpen);
    $("provider-fold").classList.toggle("open", !isCompact && providerOpen);

    const effFold = $("effort-fold");
    const effBar = $("effort-bar");
    const activeGrp = groups.find((g) => g.family === activeFamily);
    if (activeGrp) {
      effBar.innerHTML = "";
      const seg = document.createElement("div");
      seg.className = "seg";
      for (const v of activeGrp.variants) {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.mod = v.model;
        b.textContent = v.effort;
        b.classList.toggle("active", seats.includes("native:" + v.model));
        seg.appendChild(b);
      }
      const lbl = document.createElement("span");
      lbl.className = "hint";
      lbl.style.margin = "0";
      lbl.textContent = activeGrp.family.replace(/^Claude\\s+/i, "");
      effBar.appendChild(seg);
      effBar.appendChild(lbl);
      const sub = chips.querySelector(".c-sub.open");
      const chip = sub && sub.parentElement;
      if (chip) {
        const cr = chip.getBoundingClientRect(), rr = chips.getBoundingClientRect(), bw = effBar.getBoundingClientRect().width || 195;
        effBar.style.marginLeft = Math.round(Math.max(0, Math.min(Math.max(0, rr.width - bw), cr.left - rr.left))) + "px";
      }
      effFold.classList.add("open");
    } else {
      effFold.classList.remove("open");
    }

    $("metrics-grid").classList.toggle("hidden", isCompact); $("interject-row").classList.toggle("hidden", isCompact); $("btn-pause").classList.toggle("hidden", isCompact);
    for (const b of $("brief-limit-seg").querySelectorAll("button")) b.classList.toggle("active", Number(b.dataset.limit) === Number(config.briefCharLimit || 1800));
    const rh = session.resetHint || {}; $("reset-hint-bar").classList.toggle("hidden", isCompact || !rh.needed); if (rh.needed) $("reset-hint-text").textContent = "💡 " + (rh.reason || "建议重开空白顾问");
    renderInterjectChips($("interject-chips"), isCompact ? [] : session.pendingUserInterjection, () => callServerTool("app_control", { control: "clear_interjection", sessionId: currentState?.activeSessionId || "default" }).catch(() => {}));
    $("m-rounds").textContent = String(session.roundCount || 0);
    $("m-claude").textContent = (session.claudeReplies || 0) + "/" + (session.externalReplies || 0);
    $("m-chars").textContent = String(session.totalChars || 0);
    $("m-tokens").textContent = "~" + String((session.estClaudeTokens || 0) + (session.estExternalTokens || 0));
    $("btn-pause").disabled = session.phase !== "DEBATING";
    $("round-actions-row").classList.toggle("hidden", isCompact || (session.phase !== "ROUND_PAUSED" && session.phase !== "SLEEPING"));
    $("btn-auto-cons").classList.toggle("hidden", session.phase !== "ROUND_PAUSED");
    $("btn-evaluate").textContent = seats.length > 1 ? "发起 " + seats.length + " 模型圆桌会诊" : "请 " + parseFam(seatLabel(seats[0] || config.selectedModel, extProviders)).family + " 评估";

    const errBox = $("error-box");
    if (session.phase === "ERROR" && session.lastError) {
      errBox.textContent = "顾问异常：" + session.lastError;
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
      $("conclusion-summary").textContent = session.conclusion.summary || "（暂无定稿摘要）";
      renderList($("blindspots-list"), $("blindspots-wrap"), session.conclusion.blindSpots);
      renderList($("decisions-list"), $("decisions-wrap"), session.conclusion.pendingDecisions);
    }

    const streamCard = $("stream-card");
    if (density !== "detailed") {
      streamCard.classList.add("hidden");
    } else {
      streamCard.classList.remove("hidden");
      $("bypass-label").textContent = config.bypassArmorForAdvisor !== false ? "已开启(默认)" : "已关闭";
      const sSel = $("session-select");
      if (Array.isArray(sessions) && sessions.length > 1) {
        sSel.classList.remove("hidden");
        sSel.innerHTML = "";
        for (const item of sessions) {
          const opt = document.createElement("option");
          opt.value = item.sessionId;
          opt.textContent = item.topicSummary || item.sessionId;
          if (item.sessionId === snapshot.activeSessionId) opt.selected = true;
          sSel.appendChild(opt);
        }
      } else {
        sSel.classList.add("hidden");
      }

      const list = $("stream-list");
      list.innerHTML = "";
      const rounds = Array.isArray(session.rounds) ? session.rounds : [];
      if (rounds.length === 0) {
        const empty = document.createElement("div");
        empty.className = "hint";
        empty.textContent = "暂无圆桌会诊记录。";
        list.appendChild(empty);
      } else {
        for (const r of rounds) {
          const card = document.createElement("div");
          const cls = r.seatKind === "external" ? "external" : r.actor === "user" ? "user" : /sonnet/i.test(r.seatLabel || "") ? "sonnet" : r.actor === "claude" ? "opus" : "";
          card.className = "msg " + cls;
          const head = document.createElement("div");
          head.className = "msg-head";
          const s1 = document.createElement("span");
          s1.textContent = "#" + r.id + " · " + (r.seatLabel || r.actor);
          const s2 = document.createElement("span");
          s2.textContent = (r.chars || 0) + "字 · ~" + (r.estTokens || 0) + " tok";
          head.appendChild(s1);
          head.appendChild(s2);
          const body = document.createElement("div");
          body.className = "msg-body";
          body.textContent = r.content || "";
          card.appendChild(head);
          card.appendChild(body);
          list.appendChild(card);
        }
        list.scrollTop = list.scrollHeight;
      }
    }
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
    if (btn) callServerTool("app_set_config", { mode: btn.dataset.mode }).then(() => showToast("已切换档位（0 token 生效）")).catch(() => {});
  });
  $("cadence-seg").addEventListener("click", (e) => { const btn = e.target.closest("button[data-cadence]"); if (btn) callServerTool("app_set_config", { cadence: btn.dataset.cadence }).then(() => showToast(btn.dataset.cadence === "step_manual" ? "已切为手动逐轮" : "已切为自动多轮至共识")).catch(() => {}); });
  $("brief-limit-seg").addEventListener("click", (e) => { const btn = e.target.closest("button[data-limit]"); if (btn) callServerTool("app_set_config", { briefCharLimit: Number(btn.dataset.limit) }).then(() => showToast("简报上限已切为 ≤" + btn.dataset.limit + " 字")).catch(() => {}); });
  $("btn-reset-now").addEventListener("click", () => callServerTool("app_control", { control: "reset", sessionId: currentState?.activeSessionId || "default" }).then(() => showToast("已标记重置：下次开启全新空白顾问")).catch(() => {}));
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
      if (next.length === 0) return showToast("至少保留 1 个参会模型", true);
      if (isOn && activeFamily === fam) activeFamily = "";
      if (currentState?.config) { currentState.config.selectedSeats = next; renderState(currentState); }
      callServerTool("app_set_config", { selectedSeats: next }).catch(() => {});
      return;
    }

    const effFam = e.target.closest("button[data-fam-eff]");
    if (effFam) {
      const fam = effFam.dataset.famEff;
      activeFamily = activeFamily === fam ? "" : fam;
      if (currentState) renderState(currentState);
      return;
    }

    const togExt = e.target.closest("button[data-ext-toggle]");
    if (togExt) {
      const sid = "ext:" + togExt.dataset.extToggle;
      const next = seats.includes(sid) ? seats.filter((s) => s !== sid) : [...seats, sid];
      if (next.length === 0) return showToast("至少保留 1 个参会模型", true);
      if (currentState?.config) { currentState.config.selectedSeats = next; renderState(currentState); }
      callServerTool("app_set_config", { selectedSeats: next }).catch(() => {});
      return;
    }

    const editExt = e.target.closest("button[data-ext-edit]");
    if (editExt) {
      const id = editExt.dataset.extEdit;
      if (providerOpen && editingProviderId === id) {
        providerOpen = false;
        editingProviderId = "";
      } else {
        const p = (currentState?.config?.externalProviders || []).find((x) => x.id === id);
        if (p) {
          editingProviderId = id;
          providerOpen = true;
          $("prov-label").value = p.label || "";
          $("prov-proto").value = p.protocol || "openai";
          $("prov-url").value = p.baseUrl || "";
          $("prov-mid").value = p.modelId || "";
          formModels = resolveExtList(p, currentState?.config?.providerPresets || []);
          syncDatalist($("prov-m-pick"), formModels, p.modelId || "");
          $("prov-eff").value = p.effort || "auto";
          $("prov-key").value = "";
          $("prov-del").classList.remove("hidden");
        }
      }
      if (currentState) renderState(currentState);
    }
  });
  $("effort-bar").addEventListener("click", (e) => {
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
    callServerTool("app_set_config", { selectedSeats: next }).then(() => showToast("已切换强度：" + mod)).catch(() => {});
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
    syncDatalist($("prov-m-pick"), formModels, $("prov-mid").value);
    $("prov-key").placeholder = p.optionalKey ? "本地/免密服务可留空 API Key" : "输入 API Key（仅存本地 secrets.json）";
  }
  $("prov-m-pick").addEventListener("change", (e) => { if (e.target.value) $("prov-mid").value = e.target.value; });
  $("prov-preset").addEventListener("change", (e) => applyPanelPreset(e.target.value, true));
  $("prov-imp-tgl").addEventListener("click", () => { importOpen = !importOpen; if (currentState) renderState(currentState); });
  $("prov-imp-btn").addEventListener("click", () => {
    const txt = $("prov-imp-txt").value.trim();
    if (!txt) return showToast("请先粘贴供应商插件 JSON", true);
    callServerTool("app_manage_provider", { action: "import_plugin", pluginJson: txt })
      .then((res) => { if (res && !res.isError) { importOpen = false; $("prov-imp-txt").value = ""; if (currentState) renderState(currentState); showToast(res.content?.[0]?.text || "已导入插件"); } }).catch(() => {});
  });
  $("prov-fetch").addEventListener("click", () => {
    showToast("正在拉取可用模型列表...");
    callServerTool("app_manage_provider", { action: "fetch_models", id: editingProviderId || undefined, protocol: $("prov-proto").value, baseUrl: $("prov-url").value, apiKey: $("prov-key").value })
      .then((res) => {
        const list = res?.structuredContent?.fetchedModels;
        if (Array.isArray(list) && list.length > 0) { formModels = [...list]; syncDatalist($("prov-m-pick"), list, $("prov-mid").value); showToast("已获取 " + list.length + " 个模型，请从下拉列表选择"); }
      }).catch(() => {});
  });
  $("toggle-provider-btn").addEventListener("click", () => {
    if (providerOpen && !editingProviderId) { providerOpen = false; importOpen = false; }
    else { editingProviderId = ""; providerOpen = true; syncPresetSelect($("prov-preset"), currentState?.config?.providerPresets || []); applyPanelPreset($("prov-preset").value || "deepseek", true); $("prov-key").value = ""; $("prov-del").classList.add("hidden"); }
    if (currentState) renderState(currentState);
  });
  $("prov-save").addEventListener("click", () => {
    callServerTool("app_manage_provider", {
      action: "save", id: editingProviderId || undefined, label: $("prov-label").value,
      protocol: $("prov-proto").value, baseUrl: $("prov-url").value, modelId: $("prov-mid").value,
      effort: $("prov-eff").value, apiKey: $("prov-key").value, availableModels: formModels,
    }).then((res) => { if (res && !res.isError) { $("prov-key").value = ""; providerOpen = false; editingProviderId = ""; if (currentState) renderState(currentState); showToast("已保存并加入圆桌"); } }).catch(() => {});
  });
  $("prov-test").addEventListener("click", () => {
    showToast("正在测试连通性...");
    callServerTool("app_manage_provider", { action: "test", id: editingProviderId || undefined, label: $("prov-label").value, protocol: $("prov-proto").value, baseUrl: $("prov-url").value, modelId: $("prov-mid").value, effort: $("prov-eff").value, apiKey: $("prov-key").value })
      .then((res) => { if (res && !res.isError) showToast(res.content?.[0]?.text || "连接成功"); }).catch(() => {});
  });
  $("prov-del").addEventListener("click", () => {
    if (!editingProviderId) return;
    callServerTool("app_manage_provider", { action: "delete", id: editingProviderId })
      .then((res) => { if (res && !res.isError) { providerOpen = false; editingProviderId = ""; if (currentState) renderState(currentState); showToast("已移除外部模型"); } }).catch(() => {});
  });
  $("btn-bypass").addEventListener("click", () => callServerTool("app_set_config", { bypassArmorForAdvisor: !(currentState?.config?.bypassArmorForAdvisor !== false) }).then(() => showToast("已更新外部提示词隔离设置")).catch(() => {}));
  $("btn-evaluate").addEventListener("click", async () => {
    const seats = currentState?.config?.selectedSeats || [], ext = currentState?.config?.externalProviders || [];
    if (await sendChatMessage("/council 请立即按照协议对当前核心任务唤起空白圆桌顾问（参会席位：" + seats.map((s) => seatLabel(s, ext)).join(" + ") + "，当前档位：" + (currentState?.config?.mode || "guided") + "）进行去偏评估并收敛方案。")) showToast("已发起圆桌评估请求");
  });
  $("btn-reset").addEventListener("click", () => callServerTool("app_control", { control: "reset", sessionId: currentState?.activeSessionId || "default" }).then(() => showToast("已标记重置：下次将开启全新空白顾问")).catch(() => {}));
  $("btn-pause").addEventListener("click", () => callServerTool("app_control", { control: "pause", sessionId: currentState?.activeSessionId || "default" }).then(() => showToast("已发出暂停信号")).catch(() => {}));
  $("btn-next-round").addEventListener("click", async () => {
    const extra = $("interject-input").value.trim();
    if (extra) {
      $("interject-input").value = "";
      await callServerTool("app_control", { control: "interject", sessionId: currentState?.activeSessionId || "default", text: extra });
    }
    if (await sendChatMessage("/council 请结合当前分歧" + (extra ? "与补充约束（" + extra + "）" : "") + "继续推进下一轮圆桌交锋。")) showToast("已触发下一轮交锋");
  });
  $("btn-auto-cons").addEventListener("click", async () => {
    await callServerTool("app_set_config", { cadence: "auto_consensus" });
    if (await sendChatMessage("/council 请转为自动多轮模式，继续交叉互辩直至所有顾问达成共识。")) showToast("已转为自动辩至共识");
  });
  $("btn-interject").addEventListener("click", async () => {
    const txt = $("interject-input").value.trim();
    if (!txt) return;
    const res = await callServerTool("app_control", { control: "interject", sessionId: currentState?.activeSessionId || "default", text: txt });
    if (res && !res.isError) {
      $("interject-input").value = "";
      if (currentState?.session?.phase === "SLEEPING" && hostCapabilities.message) {
        await sendChatMessage("/council 我新增了约束，请带入当前休眠顾问继续讨论：" + txt);
        showToast("已注入并唤醒续聊");
      } else showToast("已写入插话约束");
    }
  });
  $("btn-copy").addEventListener("click", async () => {
    const md = currentState?.session?.conclusion?.consensusMarkdown;
    if (!md) return showToast("暂无可复制纪要", true);
    try { await navigator.clipboard.writeText(md); showToast("已复制 Markdown 纪要"); } catch { showToast("复制失败", true); }
  });
  $("btn-execute").addEventListener("click", async () => {
    const ok = await sendChatMessage("请严格按照刚才顾问圆桌达成的共识方案开始落地实施。");
    if (ok) showToast("已通知主模型按共识执行");
  });
  $("session-select").addEventListener("change", (e) => {
    callServerTool("app_control", { control: "select_session", sessionId: e.target.value }).catch(() => {});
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
        protocolVersion: "2026-01-26", appInfo: { name: "agy-council", version: "0.3.2" }, appCapabilities: { availableDisplayModes: ["inline"] },
      });
      if (initRes) { hostCapabilities = initRes.hostCapabilities || {}; applyHostContext(initRes.hostContext); }
      if (!hostCapabilities.message) { $("btn-evaluate").classList.add("hidden"); $("btn-execute").classList.add("hidden"); }
      rpcNotify("ui/notifications/initialized", {});
      await callServerTool("app_get_state", {});
    } catch (err) {
      showToast("面板初始化中：" + (err?.message || "等待宿主"), true);
    }
  }
  boot();
})();
`;

export function renderPanelHtml() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>圆桌顾问</title>
<style>${PANEL_CSS}</style>
</head>
<body>${PANEL_BODY}<script>${PANEL_SCRIPT}</script></body>
</html>`;
}
