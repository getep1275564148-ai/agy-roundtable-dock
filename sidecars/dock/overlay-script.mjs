/**
 * Browser-side Shadow DOM overlay injected into Antigravity pages via CDP.
 * Persistent shell with smooth CSS grid accordions, bottom-anchored growth,
 * split-pill model seat controls (left=toggle, right=effort/edit), and cadence controls.
 */
import crypto from "node:crypto";
import { UI_I18N_RUNTIME_JS } from "../../src/ui-i18n.mjs";
import { OVERLAY_A11Y_RUNTIME_FN, OVERLAY_I18N_SYNC_RUNTIME_FN, OVERLAY_PROVIDER_FORM_RUNTIME_FN } from "./overlay-helpers.mjs";
import { OVERLAY_PROFILES_CSS_FN, OVERLAY_PROFILES_RUNTIME_FN } from "./overlay-profiles.mjs";
import { OVERLAY_CSS_RUNTIME_FN, OVERLAY_HELPERS_RUNTIME_FN, OVERLAY_SHELL_HTML } from "./overlay-styles.mjs";

export function buildOverlayRuntimeCode({ ownerId, bindingName = "__agyCouncilInvoke" } = {}) {
  const code = `(() => {
    const OWNER = ${JSON.stringify(ownerId || Date.now())};
    const BINDING = ${JSON.stringify(bindingName)};
    const prev = globalThis.__agyCouncilDock;
    if (prev && prev.owner > OWNER) return "superseded";
    if (prev && prev.owner === OWNER) return "already-active";
    if (prev && typeof prev.dispose === "function") { try { prev.dispose(); } catch {} }

    ${UI_I18N_RUNTIME_JS}
    ${OVERLAY_CSS_RUNTIME_FN}
    ${OVERLAY_PROFILES_CSS_FN}
    ${OVERLAY_HELPERS_RUNTIME_FN}
    ${OVERLAY_A11Y_RUNTIME_FN}
    ${OVERLAY_I18N_SYNC_RUNTIME_FN}
    ${OVERLAY_PROVIDER_FORM_RUNTIME_FN}
    ${OVERLAY_PROFILES_RUNTIME_FN}

    let disposed = false, btnHost = null, drawerHost = null, pinned = false;
    let lastState = null, lastBtnSig = "", lastBtnPos = "", lastDrawerSig = "", lastCssKey = "", toastText = "", toastErr = false, toastTimer = null;
    let activeFamily = "", activeExtId = "", providerOpen = false, importOpen = false, profilesOpen = false, editingProviderId = "", rafPending = false;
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
      if (!editor) { notify(tt("toastNoComposer"), true); return false; }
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
      uiDensity: "standard", uiLocale: "zh-CN", briefCharLimit: 1800,
      knownClaudeModels: ["Claude Opus 5.5 (High)"], externalProviders: [], providerPresets: [], bypassArmorForAdvisor: true,
    };
    const getLoc = () => normLocale(getCfg().uiLocale);
    const tt = (k, fb) => uiT(getLoc(), k, fb);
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
      const prefLeft = boxRect && boxRect.width > 0 ? boxRect.right - winW : (btnRect && btnRect.width > 0 ? btnRect.right - winW : window.innerWidth - winW - 12);
      applyWinPos(win, { left: prefLeft, bottom: Math.max(12, window.innerHeight - anchorTop + 10) });
    };
    const closeDrawer = (restoreFocus = false) => {
      if (drawerHost) { drawerHost.remove(); drawerHost = null; }
      lastDrawerSig = ""; lastCssKey = ""; lastPresetsSig.v = "";
      activeFamily = ""; activeExtId = ""; providerOpen = false; importOpen = false; profilesOpen = false; editingProviderId = "";
      document.removeEventListener("pointerdown", onDocDown, true);
      document.removeEventListener("keydown", onDocKey, true);
      if (restoreFocus) focusPillButton(btnHost);
    };
    const onDocDown = (ev) => {
      if (pinned || !drawerHost) return;
      if (ev.target === drawerHost || drawerHost.contains(ev.target)) return;
      if (btnHost && (ev.target === btnHost || btnHost.contains(ev.target))) return;
      closeDrawer();
    };
    const onDocKey = (ev) => {
      if (!drawerHost || !drawerHost.shadowRoot) return;
      const sr = drawerHost.shadowRoot;
      if (ev.key === "Tab") { trapDrawerTabKey(ev, sr); return; }
      if (ev.key !== "Escape") return;
      if (profilesOpen) { profilesOpen = false; lastDrawerSig = ""; renderDrawer(); sr.getElementById("d-cfg")?.focus?.(); return; }
      if (importOpen) { importOpen = false; lastDrawerSig = ""; renderDrawer(); sr.getElementById("p-imp-tgl")?.focus?.(); return; }
      if (providerOpen) { providerOpen = false; editingProviderId = ""; lastDrawerSig = ""; renderDrawer(); sr.getElementById("d-ptgl")?.focus?.(); return; }
      if (activeFamily || activeExtId) {
        const pf = activeFamily, pe = activeExtId;
        activeFamily = ""; activeExtId = ""; lastDrawerSig = ""; renderDrawer();
        focusSeatTrigger(sr, pf ? "famEff" : "extEdit", pf || pe); return;
      }
      closeDrawer(true); renderButton();
    };
    const syncPresets = (root) => fillPresetOptions(root.getElementById("p-preset"), getCfg().providerPresets, lastPresetsSig, getLoc());
    const applyPresetToForm = (root, presetId, forceMid = true) => applyPresetFields(root, getCfg().providerPresets, presetId, forceMid, getLoc());
    const populateProvForm = (root, prov) => fillProviderForm(root, getCfg().providerPresets, prov, lastPresetsSig, getLoc());

    const ensureShell = (root) => {
      if (root.getElementById("d-win")) return;
      root.innerHTML = ${OVERLAY_SHELL_HTML};
      const winEl = root.getElementById("d-win");
      bindHeaderDrag(root.getElementById("d-hdr"), winEl, () => dragPos, (p) => { dragPos = p; }, () => { repositionDrawer(); notify(tt("toastPosReset")); }, (p) => applyWinPos(winEl, p));

      root.getElementById("d-cls").onclick = () => { closeDrawer(true); renderButton(); };
      root.getElementById("d-pin").onclick = () => { pinned = !pinned; lastDrawerSig = ""; renderDrawer(); };
      root.getElementById("d-lang").onclick = () => { const next = getLoc() === "en-US" ? "zh-CN" : "en-US"; applyOptimisticCfg({ uiLocale: next }); invoke({ action: "setConfig", uiLocale: next }); notify(uiT(next, "toastLocaleSwitched")); };
      root.getElementById("d-mode").onclick = (e) => {
        const b = e.target.closest("button[data-m]");
        if (!b) return;
        applyOptimisticCfg({ mode: b.dataset.m });
        invoke({ action: "setConfig", mode: b.dataset.m });
        notify(tt("toastModeSwitched"));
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
        notify(tt(b.dataset.c === "step_manual" ? "toastCadStep" : "toastCadAuto"));
      };
      root.getElementById("d-brf-seg").onclick = (e) => {
        const b = e.target.closest("button[data-b]");
        if (!b) return;
        const lim = Number(b.dataset.b);
        applyOptimisticCfg({ briefCharLimit: lim });
        invoke({ action: "setConfig", briefCharLimit: lim });
        notify(tt("toastBriefPrefix") + lim + tt("toastBriefSuffix"));
      };
      root.getElementById("d-rst-now").onclick = () => { invoke({ action: "control", control: "reset" }); notify(tt("toastResetMarked")); };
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
            if (next.length === 0) return notify(tt("toastMinSeat"), true);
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
          if (next.length === 0) return notify(tt("toastMinSeat"), true);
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
        const extEffBtn = e.target.closest("button[data-ext-eff]");
        if (extEffBtn) {
          const id = extEffBtn.dataset.extId, eff = extEffBtn.dataset.extEff;
          const p = (cfg.externalProviders || []).find((x) => x.id === id);
          if (p) { prevExtModel = { id, modelId: p.modelId, effort: p.effort || "auto" }; p.effort = eff; }
          lastDrawerSig = ""; renderDrawer();
          invoke({ action: "switchExtModel", id, effort: eff });
          notify(tt("toastEffortSwitched") + (eff === "auto" ? tt("effortDefault") : eff));
          return;
        }
        const extModBtn = e.target.closest("button[data-ext-mod]");
        if (extModBtn) {
          const id = extModBtn.dataset.extId, mod = extModBtn.dataset.extMod;
          const p = (cfg.externalProviders || []).find((x) => x.id === id);
          if (p) { prevExtModel = { id, modelId: p.modelId, effort: p.effort || "auto" }; p.modelId = mod; }
          activeExtId = ""; lastDrawerSig = ""; renderDrawer();
          invoke({ action: "switchExtModel", id, modelId: mod });
          return;
        }
        const extFet = e.target.closest("button[data-ext-fetch]");
        if (extFet) { invoke({ action: "fetchModels", id: extFet.dataset.extFetch, source: "tray" }); notify(tt("toastFetchingLatest")); return; }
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
        notify(tt("toastNativeEffSwitched") + mod);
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

      root.getElementById("d-ptgl").onclick = () => {
        if (providerOpen && !editingProviderId) { providerOpen = false; importOpen = false; }
        else { editingProviderId = ""; providerOpen = true; activeFamily = ""; activeExtId = ""; populateProvForm(root, null); const curPre = (getCfg().providerPresets || []).find((x) => x.id === (root.getElementById("p-preset")?.value || "deepseek")); formModels = curPre && Array.isArray(curPre.models) ? [...curPre.models] : []; }
        lastDrawerSig = ""; renderDrawer();
      };
      const uiCtx = {
        getCfg, getSess, invoke, notify, submitToComposer, closeDrawer, seatLabel, applyPresetToForm, t: tt, getLoc,
        isPinned: () => pinned,
        getEditingId: () => editingProviderId,
        getFormModels: () => formModels,
        setFormModels: (m) => { formModels = m; },
        setLastFetchReqId: (id) => { lastFetchReqId = id; },
        setPendingSaveReq: (id) => { pendingSaveReq = id; },
        toggleImport: () => { importOpen = !importOpen; lastDrawerSig = ""; renderDrawer(); },
        closeImport: () => { importOpen = false; },
        resetProviderUi: () => { providerOpen = false; importOpen = false; editingProviderId = ""; },
      };
      bindProviderFormControls(root, uiCtx);
      bindActionButtons(root, uiCtx);
      bindDockProfiles(root, { invoke, notify, t: tt, getPP: () => lastState?.promptProfiles, toggleProfiles: () => { profilesOpen = !profilesOpen; lastDrawerSig = ""; renderDrawer(); } });
    };

    const renderButton = () => {
      if (disposed) return;
      const box = findComposerBox();
      if (!box) return;
      if (!btnHost || !btnHost.isConnected) {
        btnHost = document.createElement("div");
        btnHost.id = "agy-council-dock-btn";
        btnHost.attachShadow({ mode: "open" });
        lastBtnSig = "";
        lastBtnPos = "";
      }
      if (btnHost.parentElement !== document.documentElement) {
        document.documentElement.appendChild(btnHost);
        lastBtnPos = "";
      }
      const r = box.getBoundingClientRect();
      const anchor = findFastAnchorRect(box);
      let topPx, rightPx;
      if (anchor) {
        topPx = Math.max(8, Math.round(anchor.top + anchor.height / 2 - 12.5));
        rightPx = Math.max(8, Math.round(window.innerWidth - anchor.left + 8));
      } else if (!lastBtnPos) {
        topPx = Math.max(8, Math.round(r.top - 32));
        rightPx = Math.max(8, Math.round(window.innerWidth - r.right));
      } else {
        topPx = null;
        rightPx = null;
      }
      if (topPx !== null && rightPx !== null) {
        const posKey = topPx + ":" + rightPx;
        if (posKey !== lastBtnPos) {
          lastBtnPos = posKey;
          btnHost.style.cssText = "position:fixed;z-index:2147483640;top:" + topPx + "px;right:" + rightPx + "px;left:auto;display:inline-flex;align-items:center;";
        }
      }
      const cfg = getCfg();
      const sess = getSess();
      const dark = isDark();
      const loc = normLocale(cfg.uiLocale);
      const seatCnt = Array.isArray(cfg.selectedSeats) ? cfg.selectedSeats.length : 1;
      const sig = [dark, loc, cfg.mode, sess.phase, sess.roundCount || 0, seatCnt, Boolean(drawerHost)].join(":");
      if (sig === lastBtnSig) return;
      lastBtnSig = sig;

      const dotColor = sess.phase === "DEBATING" || sess.phase === "PAUSING" ? "#fbbf24"
        : sess.phase === "ROUND_PAUSED" ? "#38bdf8"
        : sess.phase === "SLEEPING" ? "#34d399" : sess.phase === "ERROR" ? "#f87171"
        : cfg.mode === "auto" ? "#34d399" : cfg.mode === "guided" ? "#60a5fa" : "#94a3b8";
      const modeTxt = uiT(loc, cfg.mode === "off" ? "modeOff" : cfg.mode === "auto" ? "modeAuto" : "modeGuided");
      const label = sess.phase === "DEBATING" ? uiT(loc, "pillDebating") + "(" + (sess.roundCount || 0) + ")"
        : sess.phase === "ROUND_PAUSED" ? uiT(loc, "pillPaused")
        : seatCnt > 1 ? uiT(loc, "pillRoundtable") + "(" + seatCnt + ") · " + modeTxt
        : uiT(loc, "pillAdvisor") + " · " + modeTxt;
      const bg = dark ? "rgba(24,29,46,0.86)" : "rgba(255,255,255,0.92)";
      const fg = dark ? "#e2e8f0" : "#1e293b";
      const bd = drawerHost ? "1px solid #60a5fa" : ("1px solid " + (dark ? "rgba(148,163,184,0.28)" : "rgba(15,23,42,0.16)"));
      btnHost.shadowRoot.innerHTML =
        "<style>.pill{display:inline-flex;align-items:center;gap:5px;height:25px;padding:0 9px;border-radius:999px;border:" + bd +
        ";background:" + bg + ";color:" + fg + ";font-family:inherit;font-size:11.5px;font-weight:600;cursor:pointer;white-space:nowrap;backdrop-filter:blur(10px);}" +
        ".pill:hover{border-color:#60a5fa;}.pill:focus-visible{outline:2px solid #60a5fa;outline-offset:2px;}.dot{width:7px;height:7px;border-radius:50%;background:" + dotColor + ";}</style>" +
        '<button type="button" class="pill" aria-expanded="' + (drawerHost ? "true" : "false") + '" aria-controls="agy-council-dock-drawer" aria-label="' + esc(uiT(loc, drawerHost ? "pillCloseAria" : "pillOpenAria")) + '" title="' + esc(uiT(loc, "pillTitle")) + '"><span class="dot"></span><span>✦ ' + esc(label) + "</span></button>";
      btnHost.shadowRoot.querySelector(".pill").onclick = (ev) => {
        ev.stopPropagation();
        if (drawerHost) closeDrawer(true); else openDrawer();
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
      const loc = normLocale(cfg.uiLocale);
      const density = cfg.uiDensity || "standard";
      const cadence = cfg.cadence || "auto_consensus";
      const isCompact = density === "compact";
      const dark = isDark();
      const sig = buildDrawerSig(dark, cfg, sess, pinned, [activeFamily, activeExtId, providerOpen, importOpen, profilesOpen, editingProviderId, toastText, toastErr, lastState?.promptProfiles]);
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
          root.getElementById("d-sty").textContent = buildOverlayCss({ width, bg, card, fg, muted, bd }) + buildProfilesCss({ bg, fg, muted, bd });
        }

        applyDockLocale(root, loc);
        renderDockProfiles(root, lastState?.promptProfiles, loc, profilesOpen);
        const [, pCol] = PHASE_MAP[sess.phase] || PHASE_MAP.IDLE;
        const phEl = root.getElementById("d-phase");
        phEl.textContent = uiT(loc, "phase" + (PHASE_MAP[sess.phase] ? sess.phase : "IDLE"));
        phEl.style.borderColor = pCol;
        phEl.style.color = pCol;
        root.getElementById("d-pin").className = "ib" + (pinned ? " on" : "");

        for (const b of root.getElementById("d-den").querySelectorAll("button")) b.className = b.dataset.d === density ? "on" : "";
        for (const b of root.getElementById("d-mode").querySelectorAll("button")) b.className = b.dataset.m === cfg.mode ? "on" : "";
        const mhint = root.getElementById("d-mhint");
        mhint.textContent = uiT(loc, cfg.mode === "off" ? "modeDescOff" : cfg.mode === "auto" ? "modeDescAuto" : "modeDescGuided");
        mhint.className = isCompact ? "hint hidden" : "hint";

        const cadEl = root.getElementById("d-cad");
        cadEl.className = isCompact ? "seg two hidden" : "seg two";
        for (const b of cadEl.querySelectorAll("button")) b.className = b.dataset.c === cadence ? "on" : "";
        const brfSeg = root.getElementById("d-brf-seg");
        if (brfSeg) for (const b of brfSeg.querySelectorAll("button")) b.className = Number(b.dataset.b) === Number(cfg.briefCharLimit || 1800) ? "on" : "";
        const rh = sess.resetHint || {};
        const rhEl = root.getElementById("d-rst-hint");
        if (rhEl) { rhEl.className = (!isCompact && rh.needed) ? "rhint" : "rhint hidden"; const rt = root.getElementById("d-rst-txt"); if (rt && rh.needed) rt.textContent = "💡 " + (rh.reason || uiT(loc, "resetHintDefault")); }

        const groups = groupFamilies(cfg.knownClaudeModels || []);
        const seats = Array.isArray(cfg.selectedSeats) ? cfg.selectedSeats : [];
        const extProviders = Array.isArray(cfg.externalProviders) ? cfg.externalProviders : [];
        for (const g of groups) {
          const selVar = g.variants.find((v) => seats.includes("native:" + v.model));
          if (selVar) famEffortMem[g.family] = selVar.model;
        }

        const ptgl = root.getElementById("d-ptgl");
        ptgl.className = isCompact ? "btn hidden" : ("btn" + (providerOpen && !editingProviderId ? " on" : ""));

        root.getElementById("d-seats").innerHTML = renderNativeSeatsHtml(groups, seats, famEffortMem, activeFamily, loc) + (isCompact ? "" : renderExtSeatsHtml(extProviders, seats, activeExtId, loc));

        const activeGroup = groups.find((g) => g.family === activeFamily) || null;
        const activeExt = !activeGroup && activeExtId ? extProviders.find((p) => p.id === activeExtId) : null;
        const effFold = root.getElementById("d-eff-fold");
        if (activeGroup || activeExt) {
          const effIn = root.getElementById("d-eff-in");
          effIn.innerHTML = activeGroup
            ? '<div class="eff-bar"><div class="seg">' + activeGroup.variants.map((v) => '<button type="button" data-mod="' + esc(v.model) + '" class="' + (seats.includes("native:" + v.model) ? "on" : "") + '">' + esc(v.effort === "默认" ? uiT(loc, "effortDefault") : v.effort) + "</button>").join("") + '</div><span class="hint">' + esc(activeGroup.family.replace(/^Claude\\s+/i, "")) + "</span></div>"
            : renderExtTrayHtml(activeExt, cfg.providerPresets, loc);
          alignTrayUnderChip(root.getElementById("d-seats"), effIn);
          effFold.className = "fold open";
        } else {
          effFold.className = "fold";
        }

        syncPresets(root);
        const impFold = root.getElementById("p-imp-fold");
        if (impFold) impFold.className = importOpen ? "fold open" : "fold";
        root.getElementById("d-prov-fold").className = (!isCompact && providerOpen) ? "fold open" : "fold";
        syncDockAriaState(root, { pinned, isCompact, providerOpen, importOpen, effOpen: Boolean(activeGroup || activeExt), density, mode: cfg.mode, cadence, briefCharLimit: cfg.briefCharLimit || 1800 });

        const evalText = seats.length > 1 ? uiT(loc, "evalMultiPrefix") + seats.length + uiT(loc, "evalMultiSuffix") : uiT(loc, "evalSinglePrefix") + parseFam(seatLabel(seats[0] || cfg.selectedModel, cfg)).family + uiT(loc, "evalSingleSuffix");
        root.getElementById("d-cmp-act").className = isCompact ? "row" : "row hidden";
        root.getElementById("d-eval-cmp").textContent = evalText;
        root.getElementById("d-met-card").className = isCompact ? "card hidden" : "card";
        root.getElementById("d-maxr").textContent = uiT(loc, "metricsMaxPrefix") + (cfg.maxAutoRounds || 6) + uiT(loc, "metricsMaxSuffix");
        root.getElementById("d-stats").innerHTML =
          '<div class="st"><b>' + (sess.roundCount || 0) + "</b>" + esc(uiT(loc, "statRounds")) + "</div>" +
          '<div class="st"><b>' + (sess.claudeReplies || 0) + "/" + (sess.externalReplies || 0) + "</b>" + esc(uiT(loc, "statNativeApi")) + "</div>" +
          '<div class="st"><b>' + (sess.totalChars || 0) + "</b>" + esc(uiT(loc, "statChars")) + "</div>" +
          '<div class="st"><b>~' + ((sess.estClaudeTokens || 0) + (sess.estExternalTokens || 0)) + "</b>" + esc(uiT(loc, "statTok")) + "</div>";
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
          conclCard.innerHTML = '<div class="row" style="margin-bottom:5px;"><b>' + esc(uiT(loc, "conclTitleDock")) + '</b><div class="row" style="gap:4px;"><button type="button" class="btn" id="d-cpy">' + esc(uiT(loc, "copyBtn")) + '</button><button type="button" class="btn pri" id="d-exe">' + esc(uiT(loc, "execBtn")) + '</button></div></div><div style="white-space:pre-wrap;">' + esc(concl.summary || "") + "</div>";
        } else if (density === "standard") {
          conclCard.className = "card hint";
          conclCard.textContent = uiT(loc, "curSeatsPrefix") + seats.map((s) => seatLabel(s, cfg)).join(" + ") + " · " + uiT(loc, cadence === "step_manual" ? "cadenceStepShort" : "cadenceAutoShort");
        } else {
          conclCard.className = "card hidden";
        }

        const strmCard = root.getElementById("d-strm-card");
        if (density === "detailed") { strmCard.className = "card"; strmCard.innerHTML = renderStreamCardHtml(cfg, sess, loc); }
        else { strmCard.className = "card hidden"; }
      } catch (err) {
        root.innerHTML = '<div class="win" id="d-win" style="position:fixed;right:16px;bottom:80px;width:320px;padding:12px;border-radius:10px;background:#1b1f27;color:#f87171;border:1px solid #f87171;pointer-events:auto;">' + esc(uiT(loc, "renderErrPrefix")) + esc(err && err.message ? err.message : String(err)) + "</div>";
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
      focusFirstInDrawer(drawerHost.shadowRoot);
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
      if (ar && ar.action === "manageProfiles" && !ar.ok) { const pe = drawerHost?.shadowRoot?.getElementById("dp-err"); if (pe) { pe.textContent = ar.error || ""; pe.className = ar.error ? "perr" : "perr hidden"; } }
      if (ar && ar.action === "saveProvider" && pendingSaveReq && ar.reqId === pendingSaveReq) { pendingSaveReq = ""; if (ar.ok) { const pk = drawerHost?.shadowRoot?.getElementById("p-key"); if (pk) pk.value = ""; providerOpen = false; importOpen = false; editingProviderId = ""; } }
      if (ar && ar.action === "switchExtModel") { if (!ar.ok && prevExtModel && snap.config?.externalProviders) { const ep = snap.config.externalProviders.find((x) => x.id === prevExtModel.id); if (ep) { ep.modelId = prevExtModel.modelId; if (prevExtModel.effort) ep.effort = prevExtModel.effort; } } prevExtModel = null; }
      if (snap && Array.isArray(snap.fetchedModels) && snap.fetchedSource !== "tray" && (!lastFetchReqId || !snap.fetchedReqId || snap.fetchedReqId === lastFetchReqId)) { formModels = [...snap.fetchedModels]; lastFetchReqId = ""; const sr = drawerHost?.shadowRoot; if (sr) { const midEl = sr.getElementById("p-mid"); if (midEl && formModels.length && !formModels.includes(midEl.value.trim())) { const oldMid = midEl.value.trim(); midEl.value = formModels[0]; if (oldMid) notify(getLoc() === "en-US" ? ("Default " + oldMid + " unavailable; switched to " + formModels[0]) : ("原默认模型 " + oldMid + " 不在返回列表中，已自动切换为 " + formModels[0])); } syncModelPicker(sr.getElementById("p-m-pick"), formModels, midEl ? midEl.value : "", true, getLoc()); } }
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
