/**
 * Split runtime helpers for the Shadow DOM composer dock (v0.4 S0).
 * Keeps sidecars/dock/overlay-script.mjs comfortably below the 600-line hygiene limit.
 */

export const OVERLAY_PROVIDER_FORM_RUNTIME_FN = `
    const bindProviderFormControls = (root, ctx) => {
      let autoFetchTimer = null, lastAutoFetchSig = "";
      const triggerFetch = (silentIfSame = false) => {
        const proto = root.getElementById("p-proto").value;
        const url = root.getElementById("p-url").value.trim();
        const key = root.getElementById("p-key").value.trim();
        if (!/^https?:\\/\\//i.test(url)) return;
        const sig = proto + "|" + url + "|" + key;
        if (silentIfSame && (key.length < 12 || sig === lastAutoFetchSig)) return;
        lastAutoFetchSig = sig;
        const reqId = ctx.invoke({ action: "fetchModels", source: "form", id: ctx.getEditingId(), protocol: proto, baseUrl: url, apiKey: key });
        ctx.setLastFetchReqId(reqId);
        ctx.notify(silentIfSame ? "检测到 API Key，正在自动拉取可用模型..." : "正在拉取可用模型列表...");
      };
      const pSel = root.getElementById("p-preset");
      if (pSel) pSel.onchange = () => {
        lastAutoFetchSig = "";
        ctx.applyPresetToForm(root, pSel.value, true);
        const p = (ctx.getCfg().providerPresets || []).find((x) => x.id === pSel.value);
        ctx.setFormModels(p && Array.isArray(p.models) ? [...p.models] : []);
        if (root.getElementById("p-key").value.trim().length >= 12) triggerFetch(true);
      };
      const pKey = root.getElementById("p-key");
      if (pKey && pKey.addEventListener) pKey.addEventListener("input", () => {
        if (autoFetchTimer) clearTimeout(autoFetchTimer);
        if (pKey.value.trim().length < 12) return;
        autoFetchTimer = setTimeout(() => triggerFetch(true), 700);
      });
      const pPick = root.getElementById("p-m-pick");
      if (pPick) pPick.onchange = () => { if (pPick.value) root.getElementById("p-mid").value = pPick.value; };
      const pImpTgl = root.getElementById("p-imp-tgl");
      if (pImpTgl) pImpTgl.onclick = () => { ctx.toggleImport(); };
      const pImpBtn = root.getElementById("p-imp-btn");
      if (pImpBtn) pImpBtn.onclick = () => {
        const txt = root.getElementById("p-imp-txt").value.trim();
        if (!txt) return ctx.notify("请先粘贴供应商插件 JSON", true);
        ctx.invoke({ action: "importPlugin", pluginJson: txt });
        ctx.closeImport(); root.getElementById("p-imp-txt").value = "";
        ctx.notify("正在导入供应商插件...");
      };
      const pFet = root.getElementById("p-fet");
      if (pFet) pFet.onclick = () => triggerFetch(false);
      const pPrb = root.getElementById("p-prb");
      if (pPrb) pPrb.onclick = () => {
        ctx.invoke({ action: "probeProvider", id: ctx.getEditingId(), label: root.getElementById("p-lbl").value, protocol: root.getElementById("p-proto").value, baseUrl: root.getElementById("p-url").value, modelId: root.getElementById("p-mid").value, effort: root.getElementById("p-eff").value, apiKey: root.getElementById("p-key").value });
        ctx.notify("正在执行推理兼容探针...");
      };
      root.getElementById("p-sav").onclick = () => {
        const reqId = ctx.invoke({ action: "saveProvider", id: ctx.getEditingId(), label: root.getElementById("p-lbl").value, protocol: root.getElementById("p-proto").value, baseUrl: root.getElementById("p-url").value, modelId: root.getElementById("p-mid").value, effort: root.getElementById("p-eff").value, apiKey: root.getElementById("p-key").value, availableModels: ctx.getFormModels() });
        ctx.setPendingSaveReq(reqId);
        ctx.notify("正在保存 API 模型...");
      };
      root.getElementById("p-tst").onclick = () => {
        ctx.invoke({ action: "testProvider", id: ctx.getEditingId(), label: root.getElementById("p-lbl").value, protocol: root.getElementById("p-proto").value, baseUrl: root.getElementById("p-url").value, modelId: root.getElementById("p-mid").value, effort: root.getElementById("p-eff").value, apiKey: root.getElementById("p-key").value });
        ctx.notify("正在测试连通性...");
      };
      root.getElementById("p-del").onclick = () => {
        ctx.invoke({ action: "deleteProvider", id: ctx.getEditingId() });
        ctx.resetProviderUi(); ctx.notify("已移除外部模型");
      };
    };

    const bindActionButtons = (root, ctx) => {
      const runEval = async () => {
        const cfg = ctx.getCfg(), seats = Array.isArray(cfg.selectedSeats) ? cfg.selectedSeats : [];
        const cadTxt = (cfg.cadence || "auto_consensus") === "step_manual" ? "手动逐轮" : "自动多轮至共识";
        await runActionSubmit(ctx.submitToComposer, ctx.closeDrawer, ctx.isPinned(), "/council 请立即按照协议对当前核心任务唤起空白圆桌顾问（参会席位：" + seats.map((s) => ctx.seatLabel(s, cfg)).join(" + ") + "，档位：" + cfg.mode + "，推进：" + cadTxt + "）进行去偏评估并收敛方案。");
      };
      const runReset = () => { ctx.invoke({ action: "control", control: "reset" }); ctx.notify("已标记重置：下次开启全新空白顾问"); };
      root.getElementById("d-eval").onclick = runEval; root.getElementById("d-eval-cmp").onclick = runEval;
      root.getElementById("d-rst").onclick = runReset; root.getElementById("d-rst-cmp").onclick = runReset;
      root.getElementById("d-pse").onclick = () => { ctx.invoke({ action: "control", control: "pause" }); ctx.notify("已发出暂停信号，本轮返回后立即收口"); };
      root.getElementById("d-inj-btn").onclick = async () => {
        const inp = root.getElementById("d-inj-inp"), txt = inp.value.trim();
        if (!txt) return;
        inp.value = ""; ctx.invoke({ action: "control", control: "interject", text: txt });
        const ph = ctx.getSess().phase;
        if (ph === "SLEEPING" || ph === "ROUND_PAUSED") { await ctx.submitToComposer("/council 我新增了约束，请带入当前顾问继续下一轮讨论：" + txt); ctx.notify("已注入并推进下一轮"); }
        else ctx.notify("已写入插话约束，下一轮自动带入");
      };
      root.getElementById("d-next").onclick = async () => {
        const inp = root.getElementById("d-inj-inp"), extra = inp ? inp.value.trim() : "";
        if (extra) { inp.value = ""; ctx.invoke({ action: "control", control: "interject", text: extra }); }
        await runActionSubmit(ctx.submitToComposer, ctx.closeDrawer, ctx.isPinned(), "/council 请结合当前分歧" + (extra ? "与补充约束（" + extra + "）" : "") + "继续推进下一轮圆桌交锋。");
      };
      root.getElementById("d-autocons").onclick = () => {
        ctx.invoke({ action: "setConfig", cadence: "auto_consensus" });
        return runActionSubmit(ctx.submitToComposer, ctx.closeDrawer, ctx.isPinned(), "/council 请转为自动多轮模式，继续交叉互辩直至所有顾问达成共识。");
      };
      root.getElementById("d-finish").onclick = () => {
        ctx.invoke({ action: "control", control: "pause" });
        return runActionSubmit(ctx.submitToComposer, ctx.closeDrawer, ctx.isPinned(), "/council 请不再开启新轮次，立即汇总当前各方意见定稿收口。");
      };
      root.getElementById("d-concl-card").onclick = async (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.id === "d-cpy") { const ok = await copyText((ctx.getSess().conclusion || {}).consensusMarkdown || (ctx.getSess().conclusion || {}).summary || ""); ctx.notify(ok ? "已复制 Markdown 纪要" : "复制失败", !ok); }
        else if (b.id === "d-exe") await runActionSubmit(ctx.submitToComposer, ctx.closeDrawer, ctx.isPinned(), "请严格按照刚才顾问圆桌达成的共识方案开始落地实施。");
      };
      root.getElementById("d-strm-card").onclick = (e) => {
        if (e.target.closest("#d-byp")) {
          ctx.invoke({ action: "setConfig", bypassArmorForAdvisor: !(ctx.getCfg().bypassArmorForAdvisor !== false) });
          ctx.notify("已更新外部提示词隔离设置");
        }
      };
    };
`;

export const OVERLAY_A11Y_RUNTIME_FN = `
    const isVisibleFocusable = (el) => {
      if (!el || el.disabled) return false;
      if (el.getAttribute && el.getAttribute("tabindex") === "-1") return false;
      let cur = el;
      while (cur) {
        if (cur.classList && cur.classList.contains("hidden")) return false;
        if (cur.classList && cur.classList.contains("fold") && !cur.classList.contains("open")) return false;
        if (cur.getAttribute && cur.getAttribute("aria-hidden") === "true") return false;
        cur = cur.parentElement;
      }
      return true;
    };
    const getFocusableInDrawer = (root) => {
      const win = root && root.getElementById ? root.getElementById("d-win") : null;
      if (!win || !win.querySelectorAll) return [];
      const out = [];
      for (const el of win.querySelectorAll('button, input, select, textarea, [tabindex="0"]')) {
        if (isVisibleFocusable(el)) out.push(el);
      }
      return out;
    };
    const focusFirstInDrawer = (root) => {
      const target = getFocusableInDrawer(root)[0] || (root && root.getElementById ? root.getElementById("d-win") : null);
      if (target && typeof target.focus === "function") { try { target.focus(); } catch {} }
    };
    const focusPillButton = (btnHost) => {
      const pill = btnHost && btnHost.shadowRoot && btnHost.shadowRoot.querySelector ? btnHost.shadowRoot.querySelector(".pill") : null;
      if (pill && typeof pill.focus === "function") { try { pill.focus(); } catch {} }
    };
    const focusSeatTrigger = (root, dataKey, value) => {
      const box = root && root.getElementById ? root.getElementById("d-seats") : null;
      if (!box || !box.querySelectorAll) return;
      for (const el of box.querySelectorAll("button.c-sub")) {
        if (el.dataset && el.dataset[dataKey] === value && typeof el.focus === "function") { el.focus(); return; }
      }
    };
    const trapDrawerTabKey = (ev, root) => {
      if (!ev || ev.key !== "Tab" || !root) return false;
      const list = getFocusableInDrawer(root);
      if (list.length === 0) return false;
      const first = list[0], last = list[list.length - 1];
      const active = root.activeElement || document.activeElement;
      if (ev.shiftKey) {
        if (!active || active === first || !list.includes(active)) {
          if (ev.preventDefault) ev.preventDefault();
          if (typeof last.focus === "function") last.focus();
          return true;
        }
      } else if (!active || active === last || !list.includes(active)) {
        if (ev.preventDefault) ev.preventDefault();
        if (typeof first.focus === "function") first.focus();
        return true;
      }
      return false;
    };
    const setAttrSafe = (el, k, v) => { if (el && typeof el.setAttribute === "function") el.setAttribute(k, v); };
    const syncDockAriaState = (root, st) => {
      if (!root || !root.getElementById) return;
      setAttrSafe(root.getElementById("d-pin"), "aria-pressed", st.pinned ? "true" : "false");
      setAttrSafe(root.getElementById("d-ptgl"), "aria-expanded", (!st.isCompact && st.providerOpen) ? "true" : "false");
      setAttrSafe(root.getElementById("p-imp-tgl"), "aria-expanded", st.importOpen ? "true" : "false");
      setAttrSafe(root.getElementById("d-eff-fold"), "aria-hidden", st.effOpen ? "false" : "true");
      setAttrSafe(root.getElementById("d-prov-fold"), "aria-hidden", (!st.isCompact && st.providerOpen) ? "false" : "true");
      setAttrSafe(root.getElementById("p-imp-fold"), "aria-hidden", st.importOpen ? "false" : "true");
      const denEl = root.getElementById("d-den");
      if (denEl) for (const b of denEl.querySelectorAll("button")) setAttrSafe(b, "aria-pressed", b.dataset.d === st.density ? "true" : "false");
      const modeEl = root.getElementById("d-mode");
      if (modeEl) for (const b of modeEl.querySelectorAll("button")) setAttrSafe(b, "aria-pressed", b.dataset.m === st.mode ? "true" : "false");
      const cadEl = root.getElementById("d-cad");
      if (cadEl) for (const b of cadEl.querySelectorAll("button")) setAttrSafe(b, "aria-pressed", b.dataset.c === st.cadence ? "true" : "false");
      const brfEl = root.getElementById("d-brf-seg");
      if (brfEl) for (const b of brfEl.querySelectorAll("button")) setAttrSafe(b, "aria-pressed", Number(b.dataset.b) === Number(st.briefCharLimit) ? "true" : "false");
    };
`;
