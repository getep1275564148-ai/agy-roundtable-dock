/**
 * Side-pane UI module for Prompt Profiles, 5 auto-save debate switches,
 * conditional warning-only tooltips, custom-mode auto-switch, and single-textarea editor (v0.6).
 * Kept separate from panel-html.mjs to stay strictly below the 600-line hygiene limit.
 */

export const PANEL_PROFILES_CSS = `
  .prof-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
  .prof-grid { display: flex; flex-direction: column; gap: 8px; padding-top: 8px; }
  .sw-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .sw-lbl { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--fg-1); }
  .tip-wrap { position: relative; display: inline-flex; align-items: center; }
  .tip-ico { display: inline-flex; align-items: center; justify-content: center; width: 15px; height: 15px; border-radius: 999px; border: 1px solid var(--bd-1); background: rgba(148,163,184,0.1); color: var(--fg-2); font-size: 10px; font-weight: 700; cursor: help; padding: 0; line-height: 1; font-family: inherit; transition: border-color 140ms ease, color 140ms ease, background 140ms ease; }
  .tip-ico.is-warn { border-color: var(--warn); background: rgba(251,191,36,0.14); color: var(--warn); }
  .tip-pop { position: absolute; left: 0; bottom: calc(100% + 6px); z-index: 40; min-width: 185px; max-width: 245px; padding: 5px 8px; border-radius: 7px; background: var(--bg-1); color: var(--fg-1); border: 1px solid var(--bd-1); box-shadow: 0 4px 14px rgba(0,0,0,0.32); font-size: 11px; line-height: 1.4; pointer-events: none; opacity: 0; visibility: hidden; transition: opacity 140ms ease; white-space: normal; }
  .tip-wrap.is-warn .tip-pop { border-color: var(--warn); }
  .tip-wrap:hover .tip-pop, .tip-wrap:focus-within .tip-pop { opacity: 1; visibility: visible; }
  .mode-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; }
  .m-item { position: relative; min-width: 0; }
  .m-item.full { grid-column: 1 / -1; }
  .m-btn { width: 100%; text-align: left; border: 1px solid var(--bd-1); background: var(--bg-1); color: var(--fg-1); border-radius: 7px; padding: 5px 8px; font-size: 11.5px; font-weight: 500; cursor: pointer; font-family: inherit; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: border-color 140ms ease, background 140ms ease; }
  .m-btn:hover { border-color: var(--accent); }
  .m-btn.active { border-color: var(--accent); background: rgba(96,165,250,0.15); color: var(--accent); font-weight: 600; }
  .m-pop { position: absolute; top: calc(100% + 5px); left: 0; z-index: 45; width: 225px; max-width: min(245px, 80vw); padding: 6px 8px; border-radius: 7px; background: var(--bg-1); color: var(--fg-1); border: 1px solid var(--accent); box-shadow: 0 6px 18px rgba(0,0,0,0.36); font-size: 11px; line-height: 1.42; pointer-events: none; opacity: 0; visibility: hidden; transition: opacity 140ms ease; white-space: normal; }
  .m-item.right .m-pop { left: auto; right: 0; }
  .m-item:hover .m-pop, .m-item:focus-within .m-pop { opacity: 1; visibility: visible; }
  .role-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px; }
  .r-tag { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 999px; font-size: 11px; background: var(--bg-3); border: 1px solid var(--bd-1); color: var(--fg-1); }
  .r-tag button { border: 0; background: transparent; color: var(--fg-2); cursor: pointer; padding: 0 2px; font-size: 11px; line-height: 1; }
  .r-tag button:hover { color: var(--err); }
  .prof-err { font-size: 11.5px; color: var(--err); margin-top: 4px; }
  .round-sep { font-size: 11px; font-weight: 600; color: var(--fg-2); padding: 3px 6px; border-radius: 6px; background: var(--bg-3); margin-top: 4px; }
`;

export const PANEL_PROFILES_HTML = `
  <div class="card hidden" id="profiles-card">
    <div class="prof-head">
      <span class="label" id="prof-card-title" style="margin:0;">提示词与辩论策略</span>
    </div>
    <div class="prof-grid" id="prof-fold">
      <div class="mode-grid" id="prof-mode-grid" role="group" aria-label="提示词模式"></div>
      <div class="sw-row">
        <span class="sw-lbl"><span id="sw-anon-lbl">匿名互辩</span><span class="tip-wrap" id="tip-anon"><button type="button" class="tip-ico" aria-label="风险提示">i</button><span class="tip-pop" role="tooltip" id="tip-anon-txt"></span></span></span>
        <div class="seg" id="sw-anon-seg" role="group" aria-label="匿名互辩">
          <button type="button" data-val="true" aria-pressed="false">开</button>
          <button type="button" data-val="false" aria-pressed="false">关</button>
        </div>
      </div>

      <div class="sw-row">
        <span class="sw-lbl"><span id="sw-role-lbl">角色/维度分工</span><span class="tip-wrap" id="tip-role"><button type="button" class="tip-ico" aria-label="风险提示">i</button><span class="tip-pop" role="tooltip" id="tip-role-txt"></span></span></span>
        <div class="seg" id="sw-role-seg" role="group" aria-label="角色维度分工">
          <button type="button" data-val="off" aria-pressed="false">关闭</button>
          <button type="button" data-val="auto_pool" aria-pressed="false">自动池</button>
          <button type="button" data-val="custom" aria-pressed="false">自定义</button>
        </div>
      </div>
      <div id="custom-roles-box" class="hidden" style="padding:6px 8px;border-radius:7px;background:var(--bg-1);border:1px solid var(--bd-1);">
        <div class="row" style="gap:5px;">
          <input type="text" class="grow" id="custom-role-inp" aria-label="新增角色维度" placeholder="输入自定义角色维度（1-8 项，自动保存）" />
          <button type="button" class="btn" id="custom-role-add">添加</button>
        </div>
        <div class="role-tags" id="custom-role-tags"></div>
      </div>

      <div class="sw-row">
        <span class="sw-lbl"><span id="sw-debate-lbl">交叉讨论</span><span class="tip-wrap" id="tip-debate"><button type="button" class="tip-ico" aria-label="风险提示">i</button><span class="tip-pop" role="tooltip" id="tip-debate-txt"></span></span></span>
        <div class="seg" id="sw-debate-seg" role="group" aria-label="交叉讨论">
          <button type="button" data-val="conditional" aria-pressed="false">按需</button>
          <button type="button" data-val="force" aria-pressed="false">强制1轮</button>
          <button type="button" data-val="off" aria-pressed="false">关闭</button>
        </div>
      </div>

      <div class="sw-row">
        <span class="sw-lbl"><span id="sw-free-lbl">定向补充</span><span class="tip-wrap" id="tip-free"><button type="button" class="tip-ico" aria-label="风险提示">i</button><span class="tip-pop" role="tooltip" id="tip-free-txt"></span></span></span>
        <div class="seg" id="sw-free-seg" role="group" aria-label="定向补充">
          <button type="button" data-val="false" aria-pressed="false">关闭</button>
          <button type="button" data-val="true" aria-pressed="false">开启</button>
        </div>
      </div>

      <div class="sw-row">
        <span class="sw-lbl"><span id="sw-coord-lbl">主模型参与</span><span class="tip-wrap" id="tip-coord"><button type="button" class="tip-ico" aria-label="风险提示">i</button><span class="tip-pop" role="tooltip" id="tip-coord-txt"></span></span></span>
        <div class="seg" id="sw-coord-seg" role="group" aria-label="主模型参与">
          <button type="button" data-val="false" aria-pressed="false">关闭</button>
          <button type="button" data-val="true" aria-pressed="false">参与</button>
        </div>
      </div>

      <div>
        <div class="row" style="margin-bottom:4px;">
          <span class="label" id="prof-prompt-lbl" style="margin:0;">自定义提示词（手动保存）</span>
          <span class="hint" id="prof-dirty-tag" style="margin:0;color:var(--warn);"></span>
        </div>
        <textarea id="prof-prompt-txt" rows="4" style="width:100%;" aria-label="自定义提示词"></textarea>
        <div class="prof-err hidden" id="prof-err-box"></div>
        <div class="row" style="margin-top:6px;gap:5px;">
          <button type="button" class="btn primary" id="prof-save-btn">保存提示词</button>
          <button type="button" class="btn" id="prof-discard-btn" disabled>放弃修改</button>
          <button type="button" class="btn" id="prof-reset-cur-btn">恢复默认</button>
          <button type="button" class="btn warn" id="prof-reset-all-btn">全部初始化</button>
        </div>
      </div>
    </div>
  </div>
`;

export const PANEL_PROFILES_JS = `
  let profilesOpen = false;
  let promptDirty = false;
  let lastRenderedPrompt = "";

  function setAlwaysTip(wrapId, txtId, msg, isWarn) {
    const w = $(wrapId), t = $(txtId);
    if (!w || !t) return;
    t.textContent = msg || "";
    w.classList.remove("hidden");
    w.classList.toggle("is-warn", Boolean(isWarn));
    const ico = w.querySelector(".tip-ico");
    if (ico) ico.classList.toggle("is-warn", Boolean(isWarn));
  }

  function applyProfilesLocale(loc) {
    const s = (id, k) => { const el = $(id); if (el) el.textContent = uiT(loc, k); };
    s("prof-card-title", "profCardTitle");
    const tgl = $("prof-toggle-btn");
    if (tgl) { tgl.title = uiT(loc, "profCardTitle"); tgl.setAttribute("aria-label", uiT(loc, "profCardTitle")); }
    s("sw-anon-lbl", "swAnonLbl");
    s("sw-role-lbl", "swRoleLbl");
    s("sw-debate-lbl", "swDebateLbl");
    s("sw-free-lbl", "swFreeLbl");
    s("sw-coord-lbl", "swCoordLbl");
    s("prof-prompt-lbl", "profPromptLbl");
    s("prof-save-btn", "profSaveBtn");
    s("prof-discard-btn", "profDiscardBtn");
    s("prof-reset-cur-btn", "profResetCurBtn");
    s("prof-reset-all-btn", "profResetAllBtn");
    s("custom-role-add", "profRoleAddBtn");
    const inp = $("custom-role-inp");
    if (inp) inp.placeholder = uiT(loc, "profRolePh");
    const setSeg = (id, map) => {
      const el = $(id);
      if (!el) return;
      for (const b of el.querySelectorAll("button")) if (map[b.dataset.val]) b.textContent = uiT(loc, map[b.dataset.val]);
    };
    setSeg("sw-anon-seg", { "true": "swOn", "false": "swOff" });
    setSeg("sw-role-seg", { off: "swOff", auto_pool: "swRoleAuto", custom: "swCustom" });
    setSeg("sw-debate-seg", { conditional: "swDebateCond", force: "swDebateForce", off: "swOff" });
    setSeg("sw-free-seg", { "false": "swOff", "true": "swOn" });
    setSeg("sw-coord-seg", { "false": "swOff", "true": "swCoordJoin" });
  }

  function renderProfilesSection(pp, isCompact, loc) {
    const card = $("profiles-card"), tgl = $("prof-toggle-btn");
    if (!card || !pp) return;
    const rec = $("prof-rec-badge");
    if (rec) rec.textContent = uiT(loc, "profRecPrefix") + (pp.recommendedSeats || "2–3") + uiT(loc, "profRecSuffix");
    if (tgl) {
      tgl.classList.toggle("primary", profilesOpen);
      tgl.setAttribute("aria-expanded", profilesOpen ? "true" : "false");
    }
    card.classList.toggle("hidden", !profilesOpen);
    applyProfilesLocale(loc);
    if (!profilesOpen) return;

    const grid = $("prof-mode-grid");
    const presets = Array.isArray(pp.presets) ? pp.presets : [];
    const sig = loc + ":" + pp.activeMode + ":" + pp.basePresetId + ":" + String(Boolean(pp.hasLastCustom));
    if (grid && grid.dataset.sig !== sig) {
      grid.dataset.sig = sig;
      grid.innerHTML = "";
      presets.forEach((p, idx) => {
        const wrap = document.createElement("div");
        wrap.className = "m-item" + (idx % 2 === 1 ? " right" : "");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "m-btn" + (pp.activeMode === p.id ? " active" : "");
        btn.dataset.modeId = p.id;
        btn.setAttribute("aria-pressed", pp.activeMode === p.id ? "true" : "false");
        btn.textContent = loc === "en-US" ? p.nameEn : p.nameZh;
        const desc = loc === "en-US" ? (p.descEn || "") : (p.descZh || "");
        const pop = document.createElement("span");
        pop.className = "m-pop";
        pop.setAttribute("role", "tooltip");
        pop.textContent = desc;
        wrap.appendChild(btn);
        wrap.appendChild(pop);
        grid.appendChild(wrap);
      });
      if (pp.activeMode === "custom" || pp.hasLastCustom) {
        const wrap = document.createElement("div");
        wrap.className = "m-item full";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "m-btn" + (pp.activeMode === "custom" ? " active" : "");
        btn.dataset.modeId = "custom";
        btn.setAttribute("aria-pressed", pp.activeMode === "custom" ? "true" : "false");
        btn.textContent = uiT(loc, pp.activeMode === "custom" ? "profCustomActive" : "profCustomLast");
        const desc = uiT(loc, "profCustomDesc");
        const pop = document.createElement("span");
        pop.className = "m-pop";
        pop.setAttribute("role", "tooltip");
        pop.textContent = desc;
        wrap.appendChild(btn);
        wrap.appendChild(pop);
        grid.appendChild(wrap);
      }
    }

    const sw = pp.switches || {};
    const markSeg = (id, val) => {
      for (const b of $(id).querySelectorAll("button")) {
        const on = b.dataset.val === String(val);
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      }
    };
    markSeg("sw-anon-seg", Boolean(sw.anonymousCrossExam));
    markSeg("sw-role-seg", sw.roleDivisionMode || "off");
    markSeg("sw-debate-seg", sw.debateRoundMode || "conditional");
    markSeg("sw-free-seg", Boolean(sw.allowFreeSpeech));
    markSeg("sw-coord-seg", Boolean(sw.coordinatorParticipates));

    setAlwaysTip("tip-anon", "tip-anon-txt", uiT(loc, "tipAnonOff"), sw.anonymousCrossExam === false);
    setAlwaysTip("tip-role", "tip-role-txt", uiT(loc, "tipRoleOff"), (sw.roleDivisionMode || "off") === "off");
    setAlwaysTip("tip-debate", "tip-debate-txt", uiT(loc, "tipDebateBoth"), sw.debateRoundMode === "off" || sw.debateRoundMode === "force");
    setAlwaysTip("tip-free", "tip-free-txt", uiT(loc, "tipFreeOn"), sw.allowFreeSpeech === true);
    setAlwaysTip("tip-coord", "tip-coord-txt", uiT(loc, "tipCoordOn"), sw.coordinatorParticipates === true);

    const rolesBox = $("custom-roles-box");
    const showRoles = sw.roleDivisionMode === "custom";
    rolesBox.classList.toggle("hidden", !showRoles);
    if (showRoles) {
      const tags = $("custom-role-tags");
      tags.innerHTML = "";
      for (const r of pp.customRoles || []) {
        const sp = document.createElement("span"); sp.className = "r-tag";
        const nm = document.createElement("span"); nm.textContent = r;
        const del = document.createElement("button"); del.type = "button"; del.dataset.delRole = r; del.textContent = "×";
        del.setAttribute("aria-label", uiT(loc, "profRoleDelAria") + r);
        sp.appendChild(nm); sp.appendChild(del); tags.appendChild(sp);
      }
    }

    const txt = $("prof-prompt-txt");
    const serverTxt = pp.effectivePromptText || "";
    if (!promptDirty || lastRenderedPrompt !== serverTxt && txt.value === lastRenderedPrompt) {
      txt.value = serverTxt;
      lastRenderedPrompt = serverTxt;
      promptDirty = false;
    }
    $("prof-dirty-tag").textContent = promptDirty ? uiT(loc, "profUnsavedTag") : "";
    $("prof-discard-btn").disabled = !promptDirty;
  }

  function bindProfilesEvents() {
    const showProfErr = (msg) => {
      const box = $("prof-err-box");
      if (!box) return;
      if (msg) { box.textContent = msg; box.classList.remove("hidden"); }
      else { box.textContent = ""; box.classList.add("hidden"); }
    };
    $("prof-toggle-btn").addEventListener("click", () => {
      profilesOpen = !profilesOpen;
      if (currentState) renderState(currentState);
    });
    $("prof-mode-grid").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-mode-id]");
      if (!b) return;
      promptDirty = false; showProfErr("");
      callServerTool("app_manage_profiles", { action: "select_mode", modeId: b.dataset.modeId })
        .then((r) => { if (r && !r.isError) showToast(tt("toastProfAutoSaved")); })
        .catch(() => {});
    });
    const bindAutoSeg = (id, key, parseVal) => {
      $(id).addEventListener("click", (e) => {
        const b = e.target.closest("button[data-val]");
        if (!b) return;
        showProfErr("");
        callServerTool("app_manage_profiles", { action: "update_switches", switches: { [key]: parseVal(b.dataset.val) } })
          .then((r) => { if (r && !r.isError) showToast(tt("toastProfAutoSaved")); })
          .catch(() => {});
      });
    };
    bindAutoSeg("sw-anon-seg", "anonymousCrossExam", (v) => v === "true");
    bindAutoSeg("sw-role-seg", "roleDivisionMode", (v) => v);
    bindAutoSeg("sw-debate-seg", "debateRoundMode", (v) => v);
    bindAutoSeg("sw-free-seg", "allowFreeSpeech", (v) => v === "true");
    bindAutoSeg("sw-coord-seg", "coordinatorParticipates", (v) => v === "true");

    $("custom-role-add").addEventListener("click", () => {
      const inp = $("custom-role-inp"), val = inp.value.trim();
      if (!val) return;
      const cur = Array.isArray(currentState?.promptProfiles?.customRoles) ? [...currentState.promptProfiles.customRoles] : [];
      cur.push(val);
      callServerTool("app_manage_profiles", { action: "update_roles", customRoles: cur }).then((r) => {
        if (r && !r.isError) { inp.value = ""; showProfErr(""); showToast(tt("toastProfAutoSaved")); }
        else if (r?.isError) showProfErr(r.content?.[0]?.text || tt("toastOpFail"));
      }).catch(() => {});
    });
    $("custom-role-tags").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-del-role]");
      if (!b) return;
      const cur = (currentState?.promptProfiles?.customRoles || []).filter((x) => x !== b.dataset.delRole);
      callServerTool("app_manage_profiles", { action: "update_roles", customRoles: cur }).then((r) => {
        if (r && !r.isError) { showProfErr(""); showToast(tt("toastProfAutoSaved")); }
        else if (r?.isError) showProfErr(r.content?.[0]?.text || tt("toastOpFail"));
      }).catch(() => {});
    });

    $("prof-prompt-txt").addEventListener("input", () => {
      promptDirty = $("prof-prompt-txt").value !== lastRenderedPrompt;
      $("prof-dirty-tag").textContent = promptDirty ? tt("profUnsavedTag") : "";
      $("prof-discard-btn").disabled = !promptDirty;
      showProfErr("");
    });
    $("prof-save-btn").addEventListener("click", () => {
      callServerTool("app_manage_profiles", { action: "save_prompt", promptText: $("prof-prompt-txt").value }).then((r) => {
        if (r && !r.isError) {
          promptDirty = false;
          lastRenderedPrompt = r.structuredContent?.promptProfiles?.effectivePromptText || $("prof-prompt-txt").value;
          showProfErr("");
          showToast(tt("toastProfPromptSaved"));
        } else if (r?.isError) {
          showProfErr(r.content?.[0]?.text || tt("toastOpFail"));
        }
      }).catch(() => {});
    });
    $("prof-discard-btn").addEventListener("click", () => {
      $("prof-prompt-txt").value = lastRenderedPrompt;
      promptDirty = false;
      $("prof-dirty-tag").textContent = "";
      $("prof-discard-btn").disabled = true;
      showProfErr("");
    });
    $("prof-reset-cur-btn").addEventListener("click", () => {
      promptDirty = false; showProfErr("");
      callServerTool("app_manage_profiles", { action: "reset_current" })
        .then((r) => { if (r && !r.isError) showToast(tt("toastProfResetCur")); })
        .catch(() => {});
    });
    $("prof-reset-all-btn").addEventListener("click", () => {
      promptDirty = false; showProfErr("");
      callServerTool("app_manage_profiles", { action: "reset_all" })
        .then((r) => { if (r && !r.isError) showToast(tt("toastProfResetAll")); })
        .catch(() => {});
    });
  }
`;
