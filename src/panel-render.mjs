/**
 * Split rendering helpers for the SEP-1865 MCP App side-pane (v0.4 S0).
 * Keeps src/panel-html.mjs comfortably below the 600-line hygiene limit.
 */

export const PANEL_RENDER_JS = `
  function renderSeatChips(chips, groups, seats, extProviders, famEffortMem, activeFamily, providerOpen, editingProviderId, isCompact) {
    chips.innerHTML = "";
    for (const g of groups) {
      const selVar = g.variants.find((v) => seats.includes("native:" + v.model));
      if (selVar) famEffortMem[g.family] = selVar.model;
      const memModel = famEffortMem[g.family] || g.variants[g.variants.length - 1]?.model || "";
      const curEff = selVar ? selVar.effort : parseFam(memModel).effort;
      const wrap = document.createElement("div");
      wrap.className = "s-chip" + (selVar ? " on" : "");

      const mainBtn = document.createElement("button");
      mainBtn.type = "button"; mainBtn.className = "c-main";
      mainBtn.dataset.famToggle = g.family; mainBtn.dataset.def = memModel;
      mainBtn.title = "点击开启或关闭该模型";
      const chk = document.createElement("span"); chk.className = "c-check"; chk.textContent = selVar ? "✓" : "○";
      const nm = document.createElement("span"); nm.textContent = g.family.replace(/^Claude\\s+/i, "");
      mainBtn.appendChild(chk); mainBtn.appendChild(nm);

      const subBtn = document.createElement("button");
      subBtn.type = "button"; subBtn.className = "c-sub" + (activeFamily === g.family ? " open" : "");
      subBtn.dataset.famEff = g.family; subBtn.title = "点击切换思考强度";
      const ef = document.createElement("span"); ef.textContent = curEff;
      const car = document.createElement("span"); car.className = "caret"; car.textContent = "▾";
      subBtn.appendChild(ef); subBtn.appendChild(car);

      wrap.appendChild(mainBtn); wrap.appendChild(subBtn); chips.appendChild(wrap);
    }

    if (isCompact) return;
    for (const p of extProviders) {
      const isExtOn = seats.includes("ext:" + p.id);
      const wrap = document.createElement("div"); wrap.className = "s-chip ext" + (isExtOn ? " on" : "");
      const mainBtn = document.createElement("button");
      mainBtn.type = "button"; mainBtn.className = "c-main";
      mainBtn.dataset.extToggle = p.id; mainBtn.title = "点击开启或关闭参会";
      const chk = document.createElement("span"); chk.className = "c-check"; chk.textContent = isExtOn ? "✓" : "○";
      const nm = document.createElement("span"); nm.textContent = p.label;
      mainBtn.appendChild(chk); mainBtn.appendChild(nm);

      const subBtn = document.createElement("button");
      subBtn.type = "button"; subBtn.className = "c-sub" + (providerOpen && editingProviderId === p.id ? " open" : "");
      subBtn.dataset.extEdit = p.id; subBtn.title = "点击编辑模型与密钥";
      const tg = document.createElement("span"); tg.textContent = p.effort && p.effort !== "auto" ? p.effort.toUpperCase() : "API";
      const car = document.createElement("span"); car.className = "caret"; car.textContent = "⚙";
      subBtn.appendChild(tg); subBtn.appendChild(car);

      wrap.appendChild(mainBtn); wrap.appendChild(subBtn); chips.appendChild(wrap);
    }
  }

  function renderEffortFold(effFold, effBar, chips, activeGrp, seats) {
    if (!activeGrp) { effFold.classList.remove("open"); return; }
    effBar.innerHTML = "";
    const seg = document.createElement("div"); seg.className = "seg";
    for (const v of activeGrp.variants) {
      const b = document.createElement("button");
      b.type = "button"; b.dataset.mod = v.model; b.textContent = v.effort;
      b.classList.toggle("active", seats.includes("native:" + v.model));
      seg.appendChild(b);
    }
    const lbl = document.createElement("span");
    lbl.className = "hint"; lbl.style.margin = "0";
    lbl.textContent = activeGrp.family.replace(/^Claude\\s+/i, "");
    effBar.appendChild(seg); effBar.appendChild(lbl);
    const sub = chips.querySelector(".c-sub.open");
    const chip = sub && sub.parentElement;
    if (chip) {
      const cr = chip.getBoundingClientRect(), rr = chips.getBoundingClientRect(), bw = effBar.getBoundingClientRect().width || 195;
      effBar.style.marginLeft = Math.round(Math.max(0, Math.min(Math.max(0, rr.width - bw), cr.left - rr.left))) + "px";
    }
    effFold.classList.add("open");
  }

  function renderStreamSection(streamCard, density, config, session, sessions, activeSessionId) {
    if (density !== "detailed") { streamCard.classList.add("hidden"); return; }
    streamCard.classList.remove("hidden");
    $("bypass-label").textContent = config.bypassArmorForAdvisor !== false ? "已开启(默认)" : "已关闭";
    const sSel = $("session-select");
    if (Array.isArray(sessions) && sessions.length > 1) {
      sSel.classList.remove("hidden"); sSel.innerHTML = "";
      for (const item of sessions) {
        const opt = document.createElement("option");
        opt.value = item.sessionId; opt.textContent = item.topicSummary || item.sessionId;
        if (item.sessionId === activeSessionId) opt.selected = true;
        sSel.appendChild(opt);
      }
    } else { sSel.classList.add("hidden"); }

    const list = $("stream-list"); list.innerHTML = "";
    const rounds = Array.isArray(session.rounds) ? session.rounds : [];
    if (rounds.length === 0) {
      const empty = document.createElement("div"); empty.className = "hint"; empty.textContent = "暂无圆桌会诊记录。";
      list.appendChild(empty); return;
    }
    for (const r of rounds) {
      const card = document.createElement("div");
      const cls = r.seatKind === "external" ? "external" : r.actor === "user" ? "user" : /sonnet/i.test(r.seatLabel || "") ? "sonnet" : r.actor === "claude" ? "opus" : "";
      card.className = "msg " + cls;
      const head = document.createElement("div"); head.className = "msg-head";
      const s1 = document.createElement("span"); s1.textContent = "#" + r.id + " · " + (r.seatLabel || r.actor);
      const s2 = document.createElement("span"); s2.textContent = (r.chars || 0) + "字 · ~" + (r.estTokens || 0) + " tok";
      head.appendChild(s1); head.appendChild(s2);
      const body = document.createElement("div"); body.className = "msg-body"; body.textContent = r.content || "";
      card.appendChild(head); card.appendChild(body); list.appendChild(card);
    }
    list.scrollTop = list.scrollHeight;
  }
`;
