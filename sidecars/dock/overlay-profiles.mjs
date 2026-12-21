/**
 * Floating Dock top-right gear settings drawer (prompt profiles, 5 auto-save switches,
 * conditional warning-only tooltips, custom-mode auto-switch, single-textarea editor).
 * Split out to keep sidecars/dock/overlay-script.mjs strictly below 600 lines.
 */

export const OVERLAY_PROFILES_CSS_FN = `
  const buildProfilesCss = ({ bg, fg, muted, bd }) =>
    ".prof-box{display:flex;flex-direction:column;gap:7px;padding:9px;border-radius:10px;background:" + bg + ";border:1px solid " + bd + ";}" +
    ".sw-row{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;}" +
    ".sw-lbl{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;color:" + fg + ";}" +
    ".tip-w{position:relative;display:inline-flex;align-items:center;}" +
    ".tip-i{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border-radius:999px;border:1px solid " + bd + ";background:rgba(148,163,184,0.1);color:" + muted + ";font-size:10px;font-weight:700;cursor:help;padding:0;line-height:1;font-family:inherit;transition:border-color 140ms ease,color 140ms ease,background 140ms ease;}" +
    ".tip-i.is-warn{border-color:#fbbf24;background:rgba(251,191,36,0.14);color:#fbbf24;}" +
    ".tip-p{position:absolute;left:0;bottom:calc(100% + 5px);z-index:50;min-width:175px;max-width:235px;padding:5px 8px;border-radius:7px;background:" + bg + ";color:" + fg + ";border:1px solid " + bd + ";box-shadow:0 4px 14px rgba(0,0,0,0.4);font-size:11px;line-height:1.35;pointer-events:none;opacity:0;visibility:hidden;transition:opacity 140ms ease;white-space:normal;}" +
    ".tip-w.is-warn .tip-p{border-color:#fbbf24;}" +
    ".tip-w:hover .tip-p,.tip-w:focus-within .tip-p{opacity:1;visibility:visible;}" +
    ".d-mgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;}" +
    ".dm-i{position:relative;min-width:0;}" +
    ".dm-i.full{grid-column:1 / -1;}" +
    ".dm-b{width:100%;text-align:left;border:1px solid " + bd + ";background:" + bg + ";color:" + fg + ";border-radius:7px;padding:5px 7px;font-size:11px;font-weight:500;cursor:pointer;font-family:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}" +
    ".dm-b:hover{border-color:#60a5fa;}" +
    ".dm-b.on{border-color:#60a5fa;background:rgba(96,165,250,0.16);color:#93c5fd;font-weight:600;}" +
    ".dm-p{position:absolute;top:calc(100% + 5px);left:0;z-index:60;width:215px;max-width:calc(100vw - 44px);padding:6px 8px;border-radius:7px;background:" + bg + ";color:" + fg + ";border:1px solid #60a5fa;box-shadow:0 6px 18px rgba(0,0,0,0.44);font-size:11px;line-height:1.38;pointer-events:none;opacity:0;visibility:hidden;transition:opacity 140ms ease;white-space:normal;}" +
    ".dm-i.right .dm-p{left:auto;right:0;}" +
    ".dm-i:hover .dm-p,.dm-i:focus-within .dm-p{opacity:1;visibility:visible;}" +
    ".rtags{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;}" +
    ".rtag{display:inline-flex;align-items:center;gap:3px;padding:2px 6px;border-radius:999px;font-size:10.5px;background:rgba(148,163,184,0.14);border:1px solid " + bd + ";color:" + fg + ";}" +
    ".rtag button{border:0;background:transparent;color:" + muted + ";cursor:pointer;padding:0 2px;font-size:11px;line-height:1;}" +
    ".rtag button:hover{color:#f87171;}" +
    ".perr{font-size:11px;color:#f87171;margin-top:2px;}";
`;

export const OVERLAY_PROFILES_HTML =
  '  <div class="fold" id="d-prof-fold" aria-hidden="true"><div class="fold-in"><div class="prof-box">' +
  '    <div class="row"><b id="dp-title" style="font-size:12px;">提示词与辩论策略</b></div>' +
  '    <div class="d-mgrid" id="dp-mode-grid" role="group" aria-label="提示词模式"></div>' +
  '    <div class="sw-row"><span class="sw-lbl"><span id="dp-anon-l">匿名互辩</span><span class="tip-w" id="dp-tip-anon"><button type="button" class="tip-i" aria-label="风险提示">i</button><span class="tip-p" role="tooltip" id="dp-tip-anon-t"></span></span></span><div class="seg" id="dp-anon" role="group"><button type="button" data-v="true">开启</button><button type="button" data-v="false">关闭</button></div></div>' +
  '    <div class="sw-row"><span class="sw-lbl"><span id="dp-role-l">角色/维度分工</span><span class="tip-w" id="dp-tip-role"><button type="button" class="tip-i" aria-label="风险提示">i</button><span class="tip-p" role="tooltip" id="dp-tip-role-t"></span></span></span><div class="seg" id="dp-role" role="group"><button type="button" data-v="off">关闭</button><button type="button" data-v="auto_pool">自动池</button><button type="button" data-v="custom">自定义</button></div></div>' +
  '    <div id="dp-rbox" class="hidden"><div class="row"><input class="grow" id="dp-rinp" placeholder="输入自定义角色维度（1-8 项）" /><button type="button" class="btn" id="dp-radd">添加</button></div><div class="rtags" id="dp-rtags"></div></div>' +
  '    <div class="sw-row"><span class="sw-lbl"><span id="dp-deb-l">交叉讨论</span><span class="tip-w" id="dp-tip-deb"><button type="button" class="tip-i" aria-label="风险提示">i</button><span class="tip-p" role="tooltip" id="dp-tip-deb-t"></span></span></span><div class="seg" id="dp-deb" role="group"><button type="button" data-v="conditional">按需</button><button type="button" data-v="force">强制1轮</button><button type="button" data-v="off">关闭</button></div></div>' +
  '    <div class="sw-row"><span class="sw-lbl"><span id="dp-free-l">定向补充</span><span class="tip-w" id="dp-tip-free"><button type="button" class="tip-i" aria-label="风险提示">i</button><span class="tip-p" role="tooltip" id="dp-tip-free-t"></span></span></span><div class="seg" id="dp-free" role="group"><button type="button" data-v="false">关闭</button><button type="button" data-v="true">开启</button></div></div>' +
  '    <div class="sw-row"><span class="sw-lbl"><span id="dp-crd-l">主模型参与</span><span class="tip-w" id="dp-tip-crd"><button type="button" class="tip-i" aria-label="风险提示">i</button><span class="tip-p" role="tooltip" id="dp-tip-crd-t"></span></span></span><div class="seg" id="dp-crd" role="group"><button type="button" data-v="false">关闭</button><button type="button" data-v="true">参与</button></div></div>' +
  '    <div class="row"><span class="hint" id="dp-plbl">自定义提示词（手动保存）</span><span class="hint" id="dp-dirty" style="color:#fbbf24;"></span></div>' +
  '    <textarea id="dp-ptxt" rows="3" aria-label="自定义提示词"></textarea>' +
  '    <div class="perr hidden" id="dp-err"></div>' +
  '    <div class="row" style="gap:4px;"><button type="button" class="btn pri" id="dp-sav">保存提示词</button><button type="button" class="btn" id="dp-dsc" disabled>放弃修改</button><button type="button" class="btn" id="dp-rcur">恢复默认</button><button type="button" class="btn warn" id="dp-rall">全部初始化</button></div>' +
  "  </div></div></div>";

export const OVERLAY_PROFILES_RUNTIME_FN = `
    let dpDirty = false, dpLastServerTxt = "";
    const setDockTip = (root, wId, tId, msg, isWarn) => {
      const w = root.getElementById(wId), t = root.getElementById(tId);
      if (!w || !t) return;
      t.textContent = msg || "";
      w.className = "tip-w" + (isWarn ? " is-warn" : "");
      const ic = w.querySelector(".tip-i");
      if (ic) ic.className = "tip-i" + (isWarn ? " is-warn" : "");
    };
    const renderDockProfiles = (root, pp, loc, isOpen) => {
      const cfgBtn = root.getElementById("d-cfg"), fold = root.getElementById("d-prof-fold");
      if (!cfgBtn || !fold) return;
      cfgBtn.className = "ib" + (isOpen ? " on" : "");
      setAttrSafe(cfgBtn, "aria-expanded", isOpen ? "true" : "false");
      cfgBtn.title = uiT(loc, "profCardTitle");
      fold.className = isOpen ? "fold open" : "fold";
      setAttrSafe(fold, "aria-hidden", isOpen ? "false" : "true");
      if (!pp) return;
      const st = (id, k) => { const e = root.getElementById(id); if (e) e.textContent = uiT(loc, k); };
      st("dp-title", "profCardTitle"); st("dp-anon-l", "swAnonLbl"); st("dp-role-l", "swRoleLbl");
      st("dp-deb-l", "swDebateLbl"); st("dp-free-l", "swFreeLbl"); st("dp-crd-l", "swCoordLbl");
      st("dp-plbl", "profPromptLbl"); st("dp-sav", "profSaveBtn"); st("dp-dsc", "profDiscardBtn");
      st("dp-rcur", "profResetCurBtn"); st("dp-rall", "profResetAllBtn"); st("dp-radd", "profRoleAddBtn");
      const rinp = root.getElementById("dp-rinp"); if (rinp) rinp.placeholder = uiT(loc, "profRolePh");
      const rec = root.getElementById("dp-rec"); if (rec) rec.textContent = uiT(loc, "profRecPrefix") + (pp.recommendedSeats || "2–3") + uiT(loc, "profRecSuffix");
      const segTxt = (id, m) => { const e = root.getElementById(id); if (!e) return; for (const b of e.querySelectorAll("button")) if (m[b.dataset.v]) b.textContent = uiT(loc, m[b.dataset.v]); };
      segTxt("dp-anon", { "true": "swOn", "false": "swOff" });
      segTxt("dp-role", { off: "swOff", auto_pool: "swRoleAuto", custom: "swCustom" });
      segTxt("dp-deb", { conditional: "swDebateCond", force: "swDebateForce", off: "swOff" });
      segTxt("dp-free", { "false": "swOff", "true": "swOn" });
      segTxt("dp-crd", { "false": "swOff", "true": "swCoordJoin" });
      const grid = root.getElementById("dp-mode-grid");
      const sig = loc + ":" + pp.activeMode + ":" + String(Boolean(pp.hasLastCustom));
      if (grid && grid.dataset.sig !== sig) {
        grid.dataset.sig = sig;
        const items = (pp.presets || []).map((p, idx) => {
          const nm = loc === "en-US" ? p.nameEn : p.nameZh;
          const ds = loc === "en-US" ? (p.descEn || "") : (p.descZh || "");
          const on = pp.activeMode === p.id;
          return '<div class="dm-i' + (idx % 2 === 1 ? " right" : "") + '"><button type="button" class="dm-b' + (on ? " on" : "") + '" data-mid="' + esc(p.id) + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(nm) + '</button><span class="dm-p" role="tooltip">' + esc(ds) + "</span></div>";
        });
        if (pp.activeMode === "custom" || pp.hasLastCustom) {
          const on = pp.activeMode === "custom";
          const nm = uiT(loc, on ? "profCustomActive" : "profCustomLast");
          const ds = uiT(loc, "profCustomDesc");
          items.push('<div class="dm-i full"><button type="button" class="dm-b' + (on ? " on" : "") + '" data-mid="custom" aria-pressed="' + (on ? "true" : "false") + '">' + esc(nm) + '</button><span class="dm-p" role="tooltip">' + esc(ds) + "</span></div>");
        }
        grid.innerHTML = items.join("");
      }
      const sw = pp.switches || {};
      const mark = (id, v) => { const e = root.getElementById(id); if (!e) return; for (const b of e.querySelectorAll("button")) { const on = b.dataset.v === String(v); b.className = on ? "on" : ""; setAttrSafe(b, "aria-pressed", on ? "true" : "false"); } };
      mark("dp-anon", Boolean(sw.anonymousCrossExam));
      mark("dp-role", sw.roleDivisionMode || "off");
      mark("dp-deb", sw.debateRoundMode || "conditional");
      mark("dp-free", Boolean(sw.allowFreeSpeech));
      mark("dp-crd", Boolean(sw.coordinatorParticipates));
      setDockTip(root, "dp-tip-anon", "dp-tip-anon-t", uiT(loc, "tipAnonOff"), sw.anonymousCrossExam === false);
      setDockTip(root, "dp-tip-role", "dp-tip-role-t", uiT(loc, "tipRoleOff"), (sw.roleDivisionMode || "off") === "off");
      setDockTip(root, "dp-tip-deb", "dp-tip-deb-t", uiT(loc, "tipDebateBoth"), sw.debateRoundMode === "off" || sw.debateRoundMode === "force");
      setDockTip(root, "dp-tip-free", "dp-tip-free-t", uiT(loc, "tipFreeOn"), sw.allowFreeSpeech === true);
      setDockTip(root, "dp-tip-crd", "dp-tip-crd-t", uiT(loc, "tipCoordOn"), sw.coordinatorParticipates === true);
      const rbox = root.getElementById("dp-rbox"), showR = sw.roleDivisionMode === "custom";
      if (rbox) rbox.className = showR ? "" : "hidden";
      if (showR) {
        const rtags = root.getElementById("dp-rtags");
        if (rtags) rtags.innerHTML = (pp.customRoles || []).map((r) => '<span class="rtag"><span>' + esc(r) + '</span><button type="button" data-dr="' + esc(r) + '">×</button></span>').join("");
      }
      const ptxt = root.getElementById("dp-ptxt"), srvTxt = pp.effectivePromptText || "";
      if (ptxt && (!dpDirty || (dpLastServerTxt !== srvTxt && ptxt.value === dpLastServerTxt))) { ptxt.value = srvTxt; dpLastServerTxt = srvTxt; dpDirty = false; }
      const dEl = root.getElementById("dp-dirty"); if (dEl) dEl.textContent = dpDirty ? uiT(loc, "profUnsavedTag") : "";
      const dsc = root.getElementById("dp-dsc"); if (dsc) dsc.disabled = !dpDirty;
    };
    const bindDockProfiles = (root, ctx) => {
      const setErr = (m) => { const e = root.getElementById("dp-err"); if (!e) return; e.textContent = m || ""; e.className = m ? "perr" : "perr hidden"; };
      const callP = (sub, extra = {}) => ctx.invoke({ action: "manageProfiles", subAction: sub, ...extra });
      root.getElementById("d-cfg").onclick = () => { ctx.toggleProfiles(); };
      root.getElementById("dp-mode-grid").onclick = (e) => {
        const b = e.target.closest("button[data-mid]");
        if (!b) return;
        dpDirty = false; setErr(""); callP("select_mode", { modeId: b.dataset.mid }); ctx.notify(ctx.t("toastProfAutoSaved"));
      };
      const bindS = (id, key, parse) => {
        root.getElementById(id).onclick = (e) => {
          const b = e.target.closest("button[data-v]");
          if (!b) return;
          setErr(""); callP("update_switches", { switches: { [key]: parse(b.dataset.v) } }); ctx.notify(ctx.t("toastProfAutoSaved"));
        };
      };
      bindS("dp-anon", "anonymousCrossExam", (v) => v === "true");
      bindS("dp-role", "roleDivisionMode", (v) => v);
      bindS("dp-deb", "debateRoundMode", (v) => v);
      bindS("dp-free", "allowFreeSpeech", (v) => v === "true");
      bindS("dp-crd", "coordinatorParticipates", (v) => v === "true");
      root.getElementById("dp-radd").onclick = () => {
        const inp = root.getElementById("dp-rinp"), v = inp.value.trim();
        if (!v) return;
        const cur = [...(ctx.getPP()?.customRoles || []), v];
        inp.value = ""; setErr(""); callP("update_roles", { customRoles: cur }); ctx.notify(ctx.t("toastProfAutoSaved"));
      };
      root.getElementById("dp-rtags").onclick = (e) => {
        const b = e.target.closest("button[data-dr]");
        if (!b) return;
        const cur = (ctx.getPP()?.customRoles || []).filter((x) => x !== b.dataset.dr);
        setErr(""); callP("update_roles", { customRoles: cur }); ctx.notify(ctx.t("toastProfAutoSaved"));
      };
      root.getElementById("dp-ptxt").oninput = () => {
        dpDirty = root.getElementById("dp-ptxt").value !== dpLastServerTxt;
        root.getElementById("dp-dirty").textContent = dpDirty ? ctx.t("profUnsavedTag") : "";
        root.getElementById("dp-dsc").disabled = !dpDirty;
        setErr("");
      };
      root.getElementById("dp-sav").onclick = () => { setErr(""); callP("save_prompt", { promptText: root.getElementById("dp-ptxt").value }); };
      root.getElementById("dp-dsc").onclick = () => { root.getElementById("dp-ptxt").value = dpLastServerTxt; dpDirty = false; root.getElementById("dp-dirty").textContent = ""; root.getElementById("dp-dsc").disabled = true; setErr(""); };
      root.getElementById("dp-rcur").onclick = () => { dpDirty = false; setErr(""); callP("reset_current"); ctx.notify(ctx.t("toastProfResetCur")); };
      root.getElementById("dp-rall").onclick = () => { dpDirty = false; setErr(""); callP("reset_all"); ctx.notify(ctx.t("toastProfResetAll")); };
    };
`;
