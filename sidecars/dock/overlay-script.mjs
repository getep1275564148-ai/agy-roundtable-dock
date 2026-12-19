/**
 * Browser-side Shadow DOM overlay injected into Antigravity pages via CDP.
 * Persistent shell with smooth CSS grid accordions, bottom-anchored growth,
 * split-pill model seat controls (left=toggle, right=effort/edit), and cadence controls.
 */
import crypto from "node:crypto";
import { OVERLAY_CSS_RUNTIME_FN, OVERLAY_HELPERS_RUNTIME_FN, OVERLAY_SHELL_HTML } from "./overlay-styles.mjs";

export function buildOverlayRuntimeCode({ ownerId, bindingName = "__agyCouncilInvoke" } = {}) {
  const code = `(() => {
    const OWNER = ${JSON.stringify(ownerId || Date.now())};
    const BINDING = ${JSON.stringify(bindingName)};
    const prev = globalThis.__agyCouncilDock;
    if (prev && prev.owner > OWNER) return "superseded";
    if (prev && prev.owner === OWNER) return "already-active";
    if (prev && typeof prev.dispose === "function") { try { prev.dispose(); } catch {} }

    ${OVERLAY_CSS_RUNTIME_FN}
    ${OVERLAY_HELPERS_RUNTIME_FN}

    let disposed = false, btnHost = null, drawerHost = null, pinned = false;
    let lastState = null, lastBtnSig = "", lastDrawerSig = "", lastCssKey = "", toastText = "", toastErr = false, toastTimer = null;
    let activeFamily = "", activeExtId = "", providerOpen = false, importOpen = false, editingProviderId = "", rafPending = false;
    let dragPos = loadDragPos(), formModels = [], reqSeq = 0, lastFetchReqId = "", pendingSaveReq = "", prevExtModel = null;
    const lastPresetsSig = { v: "" }, famEffortMem = {};

    const invoke = (payload) => {
      const reqId = payload.reqId || ("r" + (++reqSeq) + "-" + Date.now().toString(36));
      try {
        const fn = globalThis[BINDING];
        if (typeof fn === "function") fn(JSON.stringify({ ...payload, reqId, sessionId: payload.sessionId || readConvId() }));
      } catch {}
      return reqId;
    };
    const submitToComposer = async (text) => {
      const box = findComposerBox();
      const editor = box && box.querySelector('[contenteditable="true"], textarea');
      if (!editor) { notify("未找到活跃输入框，请先点击输入框", true); return false; }
      editor.focus();
      if (editor.tagName === "TEXTAREA") {
        editor.value = text;
        editor.dispatchEvent(new Event("input", { bubbles: true }));
      } else {
        document.execCommand("insertText", false, text);
      }
      await new Promise((r) => setTimeout(r, 120));
      const sendBtn = box.querySelector('button[data-testid="send-button"], button[aria-label*="Send" i], button[aria-label*="发送"]');
      if (sendBtn && !sendBtn.disabled) sendBtn.click();
      else editor.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
      return true;
    };
    const notify = (msg, isErr = false) => {
      toastText = String(msg || "");
      toastErr = Boolean(isErr);
      if (toastTimer) clearTimeout(toastTimer);
      if (toastText) toastTimer = setTimeout(() => { toastText = ""; renderDrawer(); }, 4200);
      lastDrawerSig = "";
      renderDrawer();
    };
    const getCfg = () => (lastState && lastState.config) || {
      mode: "guided", cadence: "auto_consensus", maxAutoRounds: 6,
      selectedModel: "Claude Opus 5.5 (High)", selectedSeats: ["native:Claude Opus 5.5 (High)"],
      uiDensity: "standard", briefCharLimit: 1800,
      knownClaudeModels: ["Claude Opus 5.5 (High)"], externalProviders: [], providerPresets: [], bypassArmorForAdvisor: true,
    };
    const getSess = () => (lastState && lastState.session) || {
      phase: "IDLE", roundCount: 0, claudeReplies: 0, externalReplies: 0,
      totalChars: 0, estClaudeTokens: 0, estExternalTokens: 0, rounds: [], conclusion: {},
    };
    const seatLabel = (sid, cfg) => {
      if (sid.startsWith("ext:")) {
        const p = (cfg.externalProviders || []).find((x) => x.id === sid.slice(4));
        return p ? p.label : sid.slice(4);
      }
      return sid.replace(/^native:/, "");
    };
    const applyOptimisticCfg = (patch) => {
      if (!lastState) lastState = { config: getCfg(), session: getSess() };
      if (!lastState.config) lastState.config = getCfg();
      Object.assign(lastState.config, patch);
      lastBtnSig = ""; lastDrawerSig = "";
      renderButton(); renderDrawer();
    };
    const applyOptimisticSeats = (next) => applyOptimisticCfg({ selectedSeats: next });
    const applyWinPos = (win, pos) => {
      const wr = win.getBoundingClientRect();
      const winW = (wr && wr.width > 0) ? wr.width : 392;
      const winH = (wr && wr.height > 0) ? wr.height : 340;
      const maxBot = Math.max(8, window.innerHeight - Math.min(winH, window.innerHeight - 24) - 8);
      const bottomPx = Math.round(Math.max(8, Math.min(maxBot, pos.bottom)));
      win.style.top = "auto";
      win.style.bottom = bottomPx + "px";
      win.style.maxHeight = "76vh";
      win.style.left = Math.round(Math.max(8, Math.min(Math.max(8, window.innerWidth - winW - 8), pos.left))) + "px";
    };
    const repositionDrawer = () => {
      if (!drawerHost || !drawerHost.shadowRoot) return;
      const win = drawerHost.shadowRoot.getElementById("d-win");
      if (!win) return;
      if (dragPos) { applyWinPos(win, dragPos); return; }
      const box = findComposerBox();
      const btnRect = btnHost ? btnHost.getBoundingClientRect() : null;
      const boxRect = box ? box.getBoundingClientRect() : null;
      const wr = win.getBoundingClientRect();
      const winW = (wr && wr.width > 0) ? wr.width : 392;
      const anchorTop = boxRect && boxRect.height > 0 ? boxRect.top : (btnRect ? btnRect.top : window.innerHeight - 90);
      const prefLeft = btnRect && btnRect.width > 0 ? btnRect.left - 12 : (window.innerWidth / 2 - winW / 2);
      applyWinPos(win, { left: prefLeft, bottom: Math.max(12, window.innerHeight - anchorTop + 10) });
    };
    const closeDrawer = () => {
      if (drawerHost) { drawerHost.remove(); drawerHost = null; }
      lastDrawerSig = ""; lastCssKey = ""; lastPresetsSig.v = "";
      activeFamily = ""; activeExtId = ""; providerOpen = false; importOpen = false; editingProviderId = "";
      document.removeEventListener("pointerdown", onDocDown, true);
      document.removeEventListener("keydown", onDocKey, true);
    };
    const onDocDown = (ev) => {
      if (pinned || !drawerHost) return;
      if (ev.target === drawerHost || drawerHost.contains(ev.target)) return;
      if (btnHost && (ev.target === btnHost || btnHost.contains(ev.target))) return;
      closeDrawer();
    };
    const onDocKey = (ev) => { if (ev.key === "Escape" && drawerHost) closeDrawer(); };
    const syncPresets = (root) => fillPresetOptions(root.getElementById("p-preset"), getCfg().providerPresets, lastPresetsSig);
    const applyPresetToForm = (root, presetId, forceMid = true) => applyPresetFields(root, getCfg().providerPresets, presetId, forceMid);
    const populateProvForm = (root, prov) => fillProviderForm(root, getCfg().providerPresets, prov, lastPresetsSig);

    const ensureShell = (root) => {
      if (root.getElementById("d-win")) return;
      root.innerHTML = ${OVERLAY_SHELL_HTML};
      const winEl = root.getElementById("d-win");
      bindHeaderDrag(root.getElementById("d-hdr"), winEl, () => dragPos, (p) => { dragPos = p; }, () => { repositionDrawer(); notify("已恢复默认位置"); }, (p) => applyWinPos(winEl, p));

      root.getElementById("d-cls").onclick = () => { closeDrawer(); renderButton(); };
      root.getElementById("d-pin").onclick = () => { pinned = !pinned; lastDrawerSig = ""; renderDrawer(); };
      root.getElementById("d-mode").onclick = (e) => {
        const b = e.target.closest("button[data-m]");
        if (!b) return;
        applyOptimisticCfg({ mode: b.dataset.m });
        invoke({ action: "setConfig", mode: b.dataset.m });
        notify("已切换档位（0 token 生效）");
      };
      root.getElementById("d-den").onclick = (e) => {
        const b = e.target.closest("button[data-d]");
        if (b) { applyOptimisticCfg({ uiDensity: b.dataset.d }); invoke({ action: "setConfig", uiDensity: b.dataset.d }); }
      };
      root.getElementById("d-cad").onclick = (e) => {
        const b = e.target.closest("button[data-c]");
        if (!b) return;
        applyOptimisticCfg({ cadence: b.dataset.c });
        invoke({ action: "setConfig", cadence: b.dataset.c });
        notify(b.dataset.c === "step_manual" ? "已切为手动逐轮" : "已切为自动多轮至共识");
      };
      root.getElementById("d-brf-seg").onclick = (e) => {
        const b = e.target.closest("button[data-b]");
        if (!b) return;
        const lim = Number(b.dataset.b);
        applyOptimisticCfg({ briefCharLimit: lim });
        invoke({ action: "setConfig", briefCharLimit: lim });
        notify("简报上限已切换为 ≤" + lim + " 字");
      };
      root.getElementById("d-rst-now").onclick = () => { invoke({ action: "control", control: "reset" }); notify("已标记重置：下次开启全新空白顾问"); };
      root.getElementById("d-rst-dis").onclick = () => { invoke({ action: "control", control: "dismiss_reset_hint" }); };
      root.getElementById("d-seats").onclick = (e) => {
        const cfg = getCfg();
        const seats = Array.isArray(cfg.selectedSeats) ? cfg.selectedSeats : [];
        const groups = groupFamilies(cfg.knownClaudeModels || []);

        const togFam = e.target.closest("button[data-fam-toggle]");
        if (togFam) {
          const fam = togFam.dataset.famToggle;
          const grp = groups.find((g) => g.family === fam);
          if (!grp) return;
          const famIds = new Set(grp.variants.map((v) => "native:" + v.model));
          const isOn = seats.some((s) => famIds.has(s));
          if (isOn) {
            const next = seats.filter((s) => !famIds.has(s));
            if (next.length === 0) return notify("至少保留 1 个参会模型", true);
            if (activeFamily === fam) activeFamily = "";
            applyOptimisticSeats(next);
            invoke({ action: "setConfig", selectedSeats: next });
          } else {
            const defMod = famEffortMem[fam] || togFam.dataset.def || (grp.variants[grp.variants.length - 1] && grp.variants[grp.variants.length - 1].model) || "";
            if (!defMod) return;
            const next = [...seats, "native:" + defMod];
            applyOptimisticSeats(next);
            invoke({ action: "setConfig", selectedSeats: next });
          }
          return;
        }

        const effFam = e.target.closest("button[data-fam-eff]");
        if (effFam) {
          const fam = effFam.dataset.famEff;
          activeExtId = ""; activeFamily = activeFamily === fam ? "" : fam;
          lastDrawerSig = ""; renderDrawer(); return;
        }

        const togExt = e.target.closest("button[data-ext-toggle]");
        if (togExt) {
          const sid = "ext:" + togExt.dataset.extToggle;
          const next = seats.includes(sid) ? seats.filter((s) => s !== sid) : [...seats, sid];
          if (next.length === 0) return notify("至少保留 1 个参会模型", true);
          applyOptimisticSeats(next);
          invoke({ action: "setConfig", selectedSeats: next });
          return;
        }

        const editExt = e.target.closest("button[data-ext-edit]");
        if (editExt) {
          const id = editExt.dataset.extEdit;
          activeFamily = ""; activeExtId = activeExtId === id ? "" : id;
          lastDrawerSig = ""; renderDrawer();
        }
      };

      const effIn = root.getElementById("d-eff-in");
      effIn.onclick = (e) => {
        const cfg = getCfg();
        const extModBtn = e.target.closest("button[data-ext-mod]");
        if (extModBtn) {
          const id = extModBtn.dataset.extId, mod = extModBtn.dataset.extMod;
          const p = (cfg.externalProviders || []).find((x) => x.id === id);
          if (p) { prevExtModel = { id, modelId: p.modelId }; p.modelId = mod; }
          activeExtId = ""; lastDrawerSig = ""; renderDrawer();
          invoke({ action: "switchExtModel", id, modelId: mod });
          return;
        }
        const extFet = e.target.closest("button[data-ext-fetch]");
        if (extFet) { invoke({ action: "fetchModels", id: extFet.dataset.extFetch, source: "tray" }); notify("正在拉取最新模型..."); return; }
        const extCfg = e.target.closest("button[data-ext-cfg]");
        if (extCfg) {
          const id = extCfg.dataset.extCfg;
          const prov = (cfg.externalProviders || []).find((p) => p.id === id) || null;
          activeExtId = ""; editingProviderId = id; providerOpen = true;
          populateProvForm(root, prov); formModels = prov ? resolveExtModels(prov, cfg.providerPresets) : [];
          lastDrawerSig = ""; renderDrawer(); return;
        }
        const mBtn = e.target.closest("button[data-mod]");
        if (!mBtn) return;
        const mod = mBtn.dataset.mod;
        const seats = Array.isArray(cfg.selectedSeats) ? cfg.selectedSeats : [];
        const groups = groupFamilies(cfg.knownClaudeModels || []);
        const fam = parseFam(mod).family;
        famEffortMem[fam] = mod;
        const grp = groups.find((g) => g.family === fam);
        const famIds = new Set((grp ? grp.variants : []).map((v) => "native:" + v.model));
        const next = [...seats.filter((s) => !famIds.has(s)), "native:" + mod];
        activeFamily = "";
        applyOptimisticSeats(next);
        invoke({ action: "setConfig", selectedSeats: next });
        notify("已切换强度：" + mod);
      };
      if (effIn.addEventListener) effIn.addEventListener("change", (e) => {
        const sel = e.target && e.target.id === "d-ext-sel" ? e.target : null;
        if (!sel || !sel.value) return;
        const id = sel.dataset.extId, mod = sel.value;
        const p = (getCfg().externalProviders || []).find((x) => x.id === id);
        if (p) { prevExtModel = { id, modelId: p.modelId }; p.modelId = mod; }
        activeExtId = ""; lastDrawerSig = ""; renderDrawer();
        invoke({ action: "switchExtModel", id, modelId: mod });
      });

      const pSel = root.getElementById("p-preset");
      if (pSel) pSel.onchange = () => {
        applyPresetToForm(root, pSel.value, true);
        const p = (getCfg().providerPresets || []).find((x) => x.id === pSel.value);
        formModels = p && Array.isArray(p.models) ? [...p.models] : [];
      };
      const pPick = root.getElementById("p-m-pick");
      if (pPick) pPick.onchange = () => { if (pPick.value) root.getElementById("p-mid").value = pPick.value; };
      const pImpTgl = root.getElementById("p-imp-tgl");
      if (pImpTgl) pImpTgl.onclick = () => { importOpen = !importOpen; lastDrawerSig = ""; renderDrawer(); };
      const pImpBtn = root.getElementById("p-imp-btn");
      if (pImpBtn) pImpBtn.onclick = () => {
        const txt = root.getElementById("p-imp-txt").value.trim();
        if (!txt) return notify("请先粘贴供应商插件 JSON", true);
        invoke({ action: "importPlugin", pluginJson: txt });
        importOpen = false; root.getElementById("p-imp-txt").value = "";
        notify("正在导入供应商插件...");
      };
      const pFet = root.getElementById("p-fet");
      if (pFet) pFet.onclick = () => {
        lastFetchReqId = invoke({ action: "fetchModels", source: "form", id: editingProviderId, protocol: root.getElementById("p-proto").value, baseUrl: root.getElementById("p-url").value, apiKey: root.getElementById("p-key").value });
        notify("正在拉取可用模型列表...");
      };
      root.getElementById("d-ptgl").onclick = () => {
        if (providerOpen && !editingProviderId) { providerOpen = false; importOpen = false; }
        else { editingProviderId = ""; providerOpen = true; activeFamily = ""; activeExtId = ""; populateProvForm(root, null); const curPre = (getCfg().providerPresets || []).find((x) => x.id === (root.getElementById("p-preset")?.value || "deepseek")); formModels = curPre && Array.isArray(curPre.models) ? [...curPre.models] : []; }
        lastDrawerSig = ""; renderDrawer();
      };
      root.getElementById("p-sav").onclick = () => {
        pendingSaveReq = invoke({ action: "saveProvider", id: editingProviderId, label: root.getElementById("p-lbl").value, protocol: root.getElementById("p-proto").value, baseUrl: root.getElementById("p-url").value, modelId: root.getElementById("p-mid").value, effort: root.getElementById("p-eff").value, apiKey: root.getElementById("p-key").value, availableModels: formModels });
        notify("正在保存 API 模型...");
      };
      root.getElementById("p-tst").onclick = () => {
        invoke({ action: "testProvider", id: editingProviderId, label: root.getElementById("p-lbl").value, protocol: root.getElementById("p-proto").value, baseUrl: root.getElementById("p-url").value, modelId: root.getElementById("p-mid").value, effort: root.getElementById("p-eff").value, apiKey: root.getElementById("p-key").value });
        notify("正在测试连通性...");
      };
      root.getElementById("p-del").onclick = () => {
        invoke({ action: "deleteProvider", id: editingProviderId });
        providerOpen = false; importOpen = false; editingProviderId = ""; notify("已移除外部模型");
      };

      const runEval = async () => {
        const cfg = getCfg(), seats = Array.isArray(cfg.selectedSeats) ? cfg.selectedSeats : [];
        const cadTxt = (cfg.cadence || "auto_consensus") === "step_manual" ? "手动逐轮" : "自动多轮至共识";
        await runActionSubmit(submitToComposer, closeDrawer, pinned, "/council 请立即按照协议对当前核心任务唤起空白圆桌顾问（参会席位：" + seats.map((s) => seatLabel(s, cfg)).join(" + ") + "，档位：" + cfg.mode + "，推进：" + cadTxt + "）进行去偏评估并收敛方案。");
      };
      const runReset = () => { invoke({ action: "control", control: "reset" }); notify("已标记重置：下次开启全新空白顾问"); };
      root.getElementById("d-eval").onclick = runEval; root.getElementById("d-eval-cmp").onclick = runEval;
      root.getElementById("d-rst").onclick = runReset; root.getElementById("d-rst-cmp").onclick = runReset;
      root.getElementById("d-pse").onclick = () => { invoke({ action: "control", control: "pause" }); notify("已发出暂停信号，本轮返回后立即收口"); };
      root.getElementById("d-inj-btn").onclick = async () => {
        const inp = root.getElementById("d-inj-inp"), txt = inp.value.trim();
        if (!txt) return;
        inp.value = ""; invoke({ action: "control", control: "interject", text: txt });
        const ph = getSess().phase;
        if (ph === "SLEEPING" || ph === "ROUND_PAUSED") { await submitToComposer("/council 我新增了约束，请带入当前顾问继续下一轮讨论：" + txt); notify("已注入并推进下一轮"); }
        else notify("已写入插话约束，下一轮自动带入");
      };
      root.getElementById("d-next").onclick = async () => {
        const inp = root.getElementById("d-inj-inp"), extra = inp ? inp.value.trim() : "";
        if (extra) { inp.value = ""; invoke({ action: "control", control: "interject", text: extra }); }
        await runActionSubmit(submitToComposer, closeDrawer, pinned, "/council 请结合当前分歧" + (extra ? "与补充约束（" + extra + "）" : "") + "继续推进下一轮圆桌交锋。");
      };
      root.getElementById("d-autocons").onclick = () => {
        invoke({ action: "setConfig", cadence: "auto_consensus" });
        return runActionSubmit(submitToComposer, closeDrawer, pinned, "/council 请转为自动多轮模式，继续交叉互辩直至所有顾问达成共识。");
      };
      root.getElementById("d-finish").onclick = () => {
        invoke({ action: "control", control: "pause" });
        return runActionSubmit(submitToComposer, closeDrawer, pinned, "/council 请不再开启新轮次，立即汇总当前各方意见定稿收口。");
      };
      root.getElementById("d-concl-card").onclick = async (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.id === "d-cpy") { const ok = await copyText((getSess().conclusion || {}).consensusMarkdown || (getSess().conclusion || {}).summary || ""); notify(ok ? "已复制 Markdown 纪要" : "复制失败", !ok); }
        else if (b.id === "d-exe") await runActionSubmit(submitToComposer, closeDrawer, pinned, "请严格按照刚才顾问圆桌达成的共识方案开始落地实施。");
      };
      root.getElementById("d-strm-card").onclick = (e) => {
        if (e.target.closest("#d-byp")) {
          invoke({ action: "setConfig", bypassArmorForAdvisor: !(getCfg().bypassArmorForAdvisor !== false) });
          notify("已更新外部提示词隔离设置");
        }
      };
    };

    const renderButton = () => {
      if (disposed) return;
      const footer = findFooterLeft();
      const box = footer ? null : findComposerBox();
      if (!footer && !box) return;
      if (!btnHost || !btnHost.isConnected) {
        btnHost = document.createElement("div");
        btnHost.id = "agy-council-dock-btn";
        btnHost.attachShadow({ mode: "open" });
        lastBtnSig = "";
      }
      if (footer) {
        if (btnHost.parentElement !== footer) {
          btnHost.style.cssText = "display:inline-flex;align-items:center;margin-left:6px;position:relative;z-index:20;";
          footer.appendChild(btnHost);
        }
      } else if (box) {
        if (btnHost.parentElement !== document.documentElement) document.documentElement.appendChild(btnHost);
        const r = box.getBoundingClientRect();
        btnHost.style.cssText = "position:fixed;z-index:2147483640;top:" + Math.max(8, Math.round(r.top - 32)) + "px;left:" + Math.max(12, Math.round(r.right - 135)) + "px;";
      }
      const cfg = getCfg();
      const sess = getSess();
      const dark = isDark();
      const seatCnt = Array.isArray(cfg.selectedSeats) ? cfg.selectedSeats.length : 1;
      const sig = [dark, cfg.mode, sess.phase, sess.roundCount || 0, seatCnt, Boolean(drawerHost)].join(":");
      if (sig === lastBtnSig) return;
      lastBtnSig = sig;

      const dotColor = sess.phase === "DEBATING" || sess.phase === "PAUSING" ? "#fbbf24"
        : sess.phase === "ROUND_PAUSED" ? "#38bdf8"
        : sess.phase === "SLEEPING" ? "#34d399" : sess.phase === "ERROR" ? "#f87171"
        : cfg.mode === "auto" ? "#34d399" : cfg.mode === "guided" ? "#60a5fa" : "#94a3b8";
      const label = sess.phase === "DEBATING" ? "顾问 · 讨论中(" + (sess.roundCount || 0) + ")"
        : sess.phase === "ROUND_PAUSED" ? "顾问 · 待推进"
        : seatCnt > 1 ? "圆桌(" + seatCnt + ") · " + (MODE_TEXT[cfg.mode] || "询问")
        : "顾问 · " + (MODE_TEXT[cfg.mode] || "询问");
      const bg = dark ? "rgba(24,29,46,0.86)" : "rgba(255,255,255,0.92)";
      const fg = dark ? "#e2e8f0" : "#1e293b";
      const bd = drawerHost ? "1px solid #60a5fa" : ("1px solid " + (dark ? "rgba(148,163,184,0.28)" : "rgba(15,23,42,0.16)"));
      btnHost.shadowRoot.innerHTML =
        "<style>.pill{display:inline-flex;align-items:center;gap:5px;height:25px;padding:0 9px;border-radius:999px;border:" + bd +
        ";background:" + bg + ";color:" + fg + ";font-family:inherit;font-size:11.5px;font-weight:600;cursor:pointer;white-space:nowrap;backdrop-filter:blur(10px);}" +
        ".pill:hover{border-color:#60a5fa;}.dot{width:7px;height:7px;border-radius:50%;background:" + dotColor + ";}</style>" +
        '<button type="button" class="pill" title="打开圆桌顾问面板"><span class="dot"></span><span>✦ ' + label + "</span></button>";
      btnHost.shadowRoot.querySelector(".pill").onclick = (ev) => {
        ev.stopPropagation();
        if (drawerHost) closeDrawer(); else openDrawer();
        lastBtnSig = "";
        renderButton();
      };
    };

    const renderDrawer = () => {
      if (!drawerHost || !drawerHost.shadowRoot) return;
      const root = drawerHost.shadowRoot;
      ensureShell(root);

      const cfg = getCfg();
      const sess = getSess();
      const density = cfg.uiDensity || "standard";
      const cadence = cfg.cadence || "auto_consensus";
      const isCompact = density === "compact";
      const dark = isDark();
      const sig = buildDrawerSig(dark, cfg, sess, pinned, [activeFamily, activeExtId, providerOpen, importOpen, editingProviderId, toastText, toastErr]);
      if (sig === lastDrawerSig) return;
      lastDrawerSig = sig;

      try {
        const cssKey = dark + ":" + density;
        if (cssKey !== lastCssKey) {
          lastCssKey = cssKey;
          const bg = dark ? "rgba(19,23,34,0.96)" : "rgba(255,255,255,0.98)";
          const card = dark ? "rgba(30,36,52,0.88)" : "#f3f6fb";
          const fg = dark ? "#eef1f7" : "#171a21";
          const muted = dark ? "#94a3b8" : "#64748b";
          const bd = dark ? "rgba(148,163,184,0.22)" : "rgba(15,23,42,0.14)";
          const width = density === "compact" ? 316 : density === "detailed" ? 472 : 392;
          root.getElementById("d-sty").textContent = buildOverlayCss({ width, bg, card, fg, muted, bd });
        }

        const [pTxt, pCol] = PHASE_MAP[sess.phase] || PHASE_MAP.IDLE;
        const phEl = root.getElementById("d-phase");
        phEl.textContent = pTxt;
        phEl.style.borderColor = pCol;
        phEl.style.color = pCol;
        root.getElementById("d-pin").className = "ib" + (pinned ? " on" : "");

        for (const b of root.getElementById("d-den").querySelectorAll("button")) b.className = b.dataset.d === density ? "on" : "";
        for (const b of root.getElementById("d-mode").querySelectorAll("button")) b.className = b.dataset.m === cfg.mode ? "on" : "";
        const mhint = root.getElementById("d-mhint");
        mhint.textContent = MODE_DESC[cfg.mode] || MODE_DESC.guided;
        mhint.className = isCompact ? "hint hidden" : "hint";

        const cadEl = root.getElementById("d-cad");
        cadEl.className = isCompact ? "seg two hidden" : "seg two";
        for (const b of cadEl.querySelectorAll("button")) b.className = b.dataset.c === cadence ? "on" : "";
        const brfSeg = root.getElementById("d-brf-seg");
        if (brfSeg) for (const b of brfSeg.querySelectorAll("button")) b.className = Number(b.dataset.b) === Number(cfg.briefCharLimit || 1800) ? "on" : "";
        const rh = sess.resetHint || {};
        const rhEl = root.getElementById("d-rst-hint");
        if (rhEl) { rhEl.className = (!isCompact && rh.needed) ? "rhint" : "rhint hidden"; const rt = root.getElementById("d-rst-txt"); if (rt && rh.needed) rt.textContent = "💡 " + (rh.reason || "建议重开空白顾问"); }

        const groups = groupFamilies(cfg.knownClaudeModels || []);
        const seats = Array.isArray(cfg.selectedSeats) ? cfg.selectedSeats : [];
        const extProviders = Array.isArray(cfg.externalProviders) ? cfg.externalProviders : [];
        for (const g of groups) {
          const selVar = g.variants.find((v) => seats.includes("native:" + v.model));
          if (selVar) famEffortMem[g.family] = selVar.model;
        }

        const ptgl = root.getElementById("d-ptgl");
        ptgl.className = isCompact ? "btn hidden" : ("btn" + (providerOpen && !editingProviderId ? " on" : ""));

        root.getElementById("d-seats").innerHTML = renderNativeSeatsHtml(groups, seats, famEffortMem, activeFamily) + (isCompact ? "" : renderExtSeatsHtml(extProviders, seats, activeExtId));

        const activeGroup = groups.find((g) => g.family === activeFamily) || null;
        const activeExt = !activeGroup && activeExtId ? extProviders.find((p) => p.id === activeExtId) : null;
        const effFold = root.getElementById("d-eff-fold");
        if (activeGroup || activeExt) {
          const effIn = root.getElementById("d-eff-in");
          effIn.innerHTML = activeGroup
            ? '<div class="eff-bar"><div class="seg">' + activeGroup.variants.map((v) => '<button type="button" data-mod="' + esc(v.model) + '" class="' + (seats.includes("native:" + v.model) ? "on" : "") + '">' + esc(v.effort) + "</button>").join("") + '</div><span class="hint">' + esc(activeGroup.family.replace(/^Claude\\s+/i, "")) + "</span></div>"
            : renderExtTrayHtml(activeExt, cfg.providerPresets);
          alignTrayUnderChip(root.getElementById("d-seats"), effIn);
          effFold.className = "fold open";
        } else {
          effFold.className = "fold";
        }

        syncPresets(root);
        const impFold = root.getElementById("p-imp-fold");
        if (impFold) impFold.className = importOpen ? "fold open" : "fold";
        root.getElementById("d-prov-fold").className = (!isCompact && providerOpen) ? "fold open" : "fold";

        const evalText = seats.length > 1 ? "发起 " + seats.length + " 模型圆桌会诊" : "请 " + parseFam(seatLabel(seats[0] || cfg.selectedModel, cfg)).family + " 评估";
        root.getElementById("d-cmp-act").className = isCompact ? "row" : "row hidden";
        root.getElementById("d-eval-cmp").textContent = evalText;
        root.getElementById("d-met-card").className = isCompact ? "card hidden" : "card";
        root.getElementById("d-maxr").textContent = "消耗计步器（上限 " + (cfg.maxAutoRounds || 6) + " 轮）";
        root.getElementById("d-stats").innerHTML =
          '<div class="st"><b>' + (sess.roundCount || 0) + '</b>轮次</div>' +
          '<div class="st"><b>' + (sess.claudeReplies || 0) + "/" + (sess.externalReplies || 0) + '</b>原生/API</div>' +
          '<div class="st"><b>' + (sess.totalChars || 0) + '</b>字数</div>' +
          '<div class="st"><b>~' + ((sess.estClaudeTokens || 0) + (sess.estExternalTokens || 0)) + "</b>tok</div>";
        root.getElementById("d-eval").textContent = evalText;
        root.getElementById("d-pse").disabled = sess.phase !== "DEBATING";

        const canStep = sess.phase === "ROUND_PAUSED" || sess.phase === "SLEEPING";
        root.getElementById("d-ract").className = canStep ? "row" : "row hidden";
        root.getElementById("d-autocons").className = sess.phase === "ROUND_PAUSED" ? "btn pri" : "btn pri hidden";
        root.getElementById("d-finish").className = sess.phase === "ROUND_PAUSED" ? "btn warn" : "btn warn hidden";

        const tEl = root.getElementById("d-toast");
        if (toastText) {
          tEl.textContent = toastText;
          tEl.style.color = toastErr ? "#f87171" : "#34d399";
          tEl.className = "hint";
        } else {
          tEl.className = "hint hidden";
        }

        const concl = sess.conclusion || {};
        const hasConcl = Boolean(concl.summary || (concl.blindSpots && concl.blindSpots.length) || (concl.pendingDecisions && concl.pendingDecisions.length));
        const conclCard = root.getElementById("d-concl-card");
        if (!isCompact && hasConcl) {
          conclCard.className = "card";
          conclCard.innerHTML = '<div class="row" style="margin-bottom:5px;"><b>最新共识结论</b><div class="row" style="gap:4px;"><button type="button" class="btn" id="d-cpy">复制纪要</button><button type="button" class="btn pri" id="d-exe">按共识执行</button></div></div><div style="white-space:pre-wrap;">' + esc(concl.summary || "") + "</div>";
        } else if (density === "standard") {
          conclCard.className = "card hint";
          conclCard.textContent = "当前席位：" + seats.map((s) => seatLabel(s, cfg)).join(" + ") + " · " + (cadence === "step_manual" ? "手动逐轮" : "自动多轮至共识");
        } else {
          conclCard.className = "card hidden";
        }

        const strmCard = root.getElementById("d-strm-card");
        if (density === "detailed") { strmCard.className = "card"; strmCard.innerHTML = renderStreamCardHtml(cfg, sess); }
        else { strmCard.className = "card hidden"; }
      } catch (err) {
        root.innerHTML = '<div class="win" id="d-win" style="position:fixed;right:16px;bottom:80px;width:320px;padding:12px;border-radius:10px;background:#1b1f27;color:#f87171;border:1px solid #f87171;pointer-events:auto;">顾问面板渲染异常：' + esc(err && err.message ? err.message : String(err)) + "</div>";
      }

      repositionDrawer();
    };

    const openDrawer = () => {
      if (drawerHost) return;
      drawerHost = document.createElement("div");
      drawerHost.id = "agy-council-dock-drawer";
      drawerHost.style.cssText = "position:fixed;inset:0;z-index:2147483645;pointer-events:none;";
      drawerHost.attachShadow({ mode: "open" });
      document.documentElement.appendChild(drawerHost);
      invoke({ action: "getState" });
      renderDrawer();
      document.addEventListener("pointerdown", onDocDown, true);
      document.addEventListener("keydown", onDocKey, true);
    };

    const scheduleRender = () => {
      if (rafPending || disposed) return;
      rafPending = true;
      requestAnimationFrame(() => { rafPending = false; renderButton(); if (drawerHost) repositionDrawer(); });
    };
    const obs = new MutationObserver(scheduleRender);
    obs.observe(document.body || document.documentElement, { childList: true, subtree: true });
    window.addEventListener("resize", scheduleRender);

    const dispose = () => {
      if (disposed) return;
      disposed = true;
      obs.disconnect();
      window.removeEventListener("resize", scheduleRender);
      closeDrawer();
      if (btnHost) { btnHost.remove(); btnHost = null; }
    };

    globalThis.__agyCouncilDock = {
      owner: OWNER,
      updateState: (snap) => {
      const ar = snap && snap._actionResult;
      if (ar && ar.action === "saveProvider" && pendingSaveReq && ar.reqId === pendingSaveReq) { pendingSaveReq = ""; if (ar.ok) { const pk = drawerHost?.shadowRoot?.getElementById("p-key"); if (pk) pk.value = ""; providerOpen = false; importOpen = false; editingProviderId = ""; } }
      if (ar && ar.action === "switchExtModel") { if (!ar.ok && prevExtModel && snap.config?.externalProviders) { const ep = snap.config.externalProviders.find((x) => x.id === prevExtModel.id); if (ep) ep.modelId = prevExtModel.modelId; } prevExtModel = null; }
      if (snap && Array.isArray(snap.fetchedModels) && snap.fetchedSource !== "tray" && (!lastFetchReqId || !snap.fetchedReqId || snap.fetchedReqId === lastFetchReqId)) { formModels = [...snap.fetchedModels]; lastFetchReqId = ""; const sr = drawerHost?.shadowRoot; if (sr) syncModelPicker(sr.getElementById("p-m-pick"), formModels, sr.getElementById("p-mid").value); }
      lastState = snap; lastDrawerSig = ""; renderButton(); renderDrawer();
      },
      notify, dispose,
    };
    renderButton();
    return "installed";
  })();`;

  const hash = crypto.createHash("sha256").update(code).digest("hex").slice(0, 12);
  return { code, hash };
}
