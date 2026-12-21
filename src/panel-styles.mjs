/**
 * CSS styles and static DOM template for the "圆桌顾问" MCP App panel.
 */

export const PANEL_CSS = `
  :root {
    --bg-1: var(--color-background-primary, #13151a);
    --bg-2: var(--color-background-secondary, #1b1f27);
    --bg-3: var(--color-background-tertiary, #252a35);
    --fg-1: var(--color-text-primary, #eef1f7);
    --fg-2: var(--color-text-secondary, #a2acc0);
    --fg-3: var(--color-text-tertiary, #748096);
    --bd-1: var(--color-border-primary, rgba(148, 163, 184, 0.22));
    --accent: var(--color-text-info, #60a5fa);
    --ok: var(--color-text-success, #34d399);
    --warn: var(--color-text-warning, #fbbf24);
    --err: var(--color-text-danger, #f87171);
    --purple: #a78bfa;
    --font: var(--font-sans, "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif);
    --radius: 10px;
  }
  [data-theme="light"] {
    --bg-1: var(--color-background-primary, #ffffff);
    --bg-2: var(--color-background-secondary, #f5f7fb);
    --bg-3: var(--color-background-tertiary, #eaedf4);
    --fg-1: var(--color-text-primary, #171a21);
    --fg-2: var(--color-text-secondary, #525d73);
    --fg-3: var(--color-text-tertiary, #7c879d);
    --bd-1: var(--color-border-primary, rgba(15, 23, 42, 0.14));
  }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 12px; background: var(--bg-1); color: var(--fg-1); font-family: var(--font); font-size: 13px; line-height: 1.5; }
  .stack { display: flex; flex-direction: column; gap: 10px; }
  .card { background: var(--bg-2); border: 1px solid var(--bd-1); border-radius: var(--radius); padding: 10px 12px; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .title-wrap { display: flex; align-items: center; gap: 6px; min-width: 0; white-space: nowrap; }
  .title { font-size: 15px; font-weight: 600; margin: 0; white-space: nowrap; }
  #density-seg button { padding: 3px 7px; font-size: 11.5px; min-width: 36px; }
  #lang-toggle-btn { min-width: 28px; text-align: center; }
  .badge { font-size: 11px; font-weight: 500; padding: 2px 8px; border-radius: 999px; background: var(--bg-3); color: var(--fg-2); border: 1px solid var(--bd-1); }
  .badge.debating, .badge.pausing { color: var(--warn); border-color: var(--warn); }
  .badge.sleeping { color: var(--ok); border-color: var(--ok); }
  .badge.awaiting { color: var(--accent); border-color: var(--accent); }
  .badge.error { color: var(--err); border-color: var(--err); }
  .seg { display: inline-flex; background: var(--bg-3); border: 1px solid var(--bd-1); border-radius: 8px; padding: 2px; gap: 2px; }
  .seg button { border: 0; background: transparent; color: var(--fg-2); padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: 500; cursor: pointer; font-family: inherit; }
  .seg.full { display: grid; grid-template-columns: repeat(3, 1fr); width: 100%; }
  .seg.two { display: grid; grid-template-columns: repeat(2, 1fr); width: 100%; }
  .seg button.active { background: var(--bg-1); color: var(--fg-1); box-shadow: 0 1px 2px rgba(0,0,0,0.16); }
  .hint { font-size: 11.5px; color: var(--fg-2); margin-top: 6px; }
  .label { font-size: 11.5px; color: var(--fg-2); font-weight: 600; margin-bottom: 5px; }
  select, input[type="text"], input[type="password"], textarea {
    background: var(--bg-1); color: var(--fg-1); border: 1px solid var(--bd-1);
    border-radius: 7px; padding: 6px 8px; font-size: 12px; font-family: inherit; outline: none; min-width: 0;
  }
  textarea { resize: vertical; min-height: 54px; }
  select:focus, input:focus { border-color: var(--accent); }
  button:focus-visible, select:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .grow { flex: 1; min-width: 0; }
  .btn { border: 1px solid var(--bd-1); background: var(--bg-3); color: var(--fg-1); border-radius: 7px; padding: 6px 10px; font-size: 12px; font-weight: 500; cursor: pointer; font-family: inherit; white-space: nowrap; }
  .btn:hover:not(:disabled) { filter: brightness(1.08); }
  .btn:disabled { opacity: 0.45; cursor: not-allowed; }
  .btn.primary { background: var(--accent); color: #0b111e; border-color: transparent; font-weight: 600; }
  .btn.warn { border-color: var(--warn); color: var(--warn); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
  .s-chip { display: inline-flex; align-items: stretch; border-radius: 8px; background: var(--bg-1); color: var(--fg-1); border: 1px solid var(--bd-1); overflow: hidden; transition: border-color 150ms ease, background 150ms ease; }
  .s-chip.on { border-color: var(--accent); background: rgba(96,165,250,0.14); color: var(--accent); }
  .s-chip.ext.on { border-color: var(--ok); background: rgba(52,211,153,0.13); color: var(--ok); }
  .c-main { display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent; color: inherit; padding: 4px 8px; font-size: 11.5px; font-weight: 600; cursor: pointer; font-family: inherit; }
  .c-main:hover { background: rgba(148,163,184,0.1); }
  .c-check { font-size: 10.5px; opacity: 0.9; line-height: 1; }
  .c-sub { display: inline-flex; align-items: center; gap: 3px; border: 0; border-left: 1px solid var(--bd-1); background: rgba(148,163,184,0.08); color: var(--fg-2); padding: 4px 7px; font-size: 10.5px; font-weight: 600; cursor: pointer; font-family: inherit; transition: background 140ms ease, color 140ms ease; }
  .c-sub:hover { background: rgba(148,163,184,0.16); color: var(--fg-1); }
  .s-chip.on .c-sub { border-left-color: rgba(96,165,250,0.32); color: var(--accent); }
  .s-chip.ext.on .c-sub { border-left-color: rgba(52,211,153,0.32); color: var(--ok); }
  .c-sub.open { background: rgba(96,165,250,0.22); color: var(--fg-1); }
  .caret { display: inline-block; transition: transform 180ms ease; font-size: 10px; line-height: 1; }
  .c-sub.open .caret { transform: rotate(180deg); }
  .fold { display: grid; grid-template-rows: 0fr; opacity: 0; margin-top: 0; pointer-events: none; transition: grid-template-rows 210ms cubic-bezier(0.22,1,0.36,1), opacity 160ms ease, margin-top 210ms cubic-bezier(0.22,1,0.36,1); }
  .fold.open { grid-template-rows: 1fr; opacity: 1; margin-top: 8px; pointer-events: auto; }
  .fold-in { overflow: hidden; min-height: 0; }
  .fold.open > .fold-in { overflow: visible; }
  .eff-bar { display: inline-flex; align-items: center; justify-content: flex-start; gap: 7px; padding: 5px 7px; border-radius: 8px; background: var(--bg-1); border: 1px solid var(--bd-1); max-width: 100%; transition: margin-left 160ms cubic-bezier(0.22,1,0.36,1); }
  .form { display: flex; flex-direction: column; gap: 7px; padding: 9px; border-radius: 8px; background: var(--bg-1); border: 1px solid var(--bd-1); }
  .metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .metric { background: var(--bg-3); border-radius: 7px; padding: 6px 8px; text-align: center; }
  .metric-val { font-size: 13px; font-weight: 600; color: var(--fg-1); }
  .metric-k { font-size: 10.5px; color: var(--fg-3); }
  .error-box { border: 1px solid var(--err); background: rgba(248, 113, 113, 0.1); color: var(--err); border-radius: 8px; padding: 8px 10px; font-size: 12px; }
  .section-title { font-size: 12px; font-weight: 600; color: var(--fg-2); margin: 0 0 6px; }
  .summary-text { white-space: pre-wrap; font-size: 12.5px; color: var(--fg-1); margin: 0; }
  ul.clean { margin: 4px 0 0; padding-left: 16px; color: var(--fg-1); font-size: 12px; }
  .stream { display: flex; flex-direction: column; gap: 8px; max-height: 360px; overflow-y: auto; }
  .msg { border: 1px solid var(--bd-1); border-left: 3px solid var(--accent); border-radius: 8px; padding: 8px 10px; background: var(--bg-1); }
  .msg.opus { border-left-color: var(--warn); }
  .msg.sonnet { border-left-color: var(--purple); }
  .msg.external { border-left-color: var(--ok); }
  .msg.user { border-left-color: #38bdf8; }
  .msg-head { display: flex; justify-content: space-between; font-size: 11px; color: var(--fg-3); margin-bottom: 4px; }
  .msg-body { white-space: pre-wrap; font-size: 12px; color: var(--fg-1); word-break: break-word; }
  .toast { font-size: 11.5px; color: var(--ok); min-height: 16px; }
  .toast.err { color: var(--err); }
  .rhint { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 8px; border-radius: 8px; border: 1px solid rgba(251, 191, 36, 0.45); background: rgba(251, 191, 36, 0.1); color: var(--warn); font-size: 11.5px; }
  .hidden { display: none !important; }
`;

export const PANEL_BODY = `
<div class="stack" id="app-root">
  <div class="card">
    <div class="row" style="flex-wrap:nowrap;">
      <div class="title-wrap">
        <h1 class="title" id="panel-title">圆桌顾问</h1>
        <span class="badge" id="phase-badge">待命中</span>
      </div>
      <div class="row" style="gap:4px;flex-wrap:nowrap;flex-shrink:0;">
        <div class="seg" id="density-seg" role="group" aria-label="面板密度" title="面板展示复杂度">
          <button type="button" data-density="compact" aria-pressed="false">极简</button>
          <button type="button" data-density="standard" aria-pressed="false">标准</button>
          <button type="button" data-density="detailed" aria-pressed="false">完整</button>
        </div>
        <button type="button" class="btn" id="lang-toggle-btn" style="padding:3px 7px;font-size:11px;" title="切换界面语言 / Switch to English" aria-label="切换为英文界面">EN</button>
        <button type="button" class="btn" id="prof-toggle-btn" style="padding:3px 7px;font-size:11.5px;" title="提示词与辩论策略" aria-label="提示词与辩论策略" aria-expanded="false" aria-controls="profiles-card">⚙</button>
      </div>
    </div>
    <div class="hint" id="topic-line">当前议题：尚未发起空白会诊</div>
  </div>

  <div class="card">
    <div class="label" id="mode-label">介入档位（全局生效 · 0 token 秒切）</div>
    <div class="seg full" id="mode-seg" role="group" aria-label="介入档位">
      <button type="button" data-mode="off" aria-pressed="false">关闭</button>
      <button type="button" data-mode="guided" aria-pressed="false">询问</button>
      <button type="button" data-mode="auto" aria-pressed="false">自动</button>
    </div>
    <div class="hint" id="mode-hint">高杠杆节点先亮简报等你点头。</div>
    <div class="seg two" id="cadence-seg" role="group" aria-label="推进节奏" style="margin-top:6px;">
      <button type="button" data-cadence="auto_consensus" aria-pressed="false">自动多轮（辩至共识）</button>
      <button type="button" data-cadence="step_manual" aria-pressed="false">手动逐轮（逐轮拍板）</button>
    </div>

    <div class="row" style="margin-top:10px;">
      <span style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;">
        <span class="label" id="seats-label" style="margin:0;">参会席位（点左侧开关模型 · 点右侧选强度）</span>
        <span class="badge" id="prof-rec-badge">推荐 2–3 席</span>
      </span>
      <button type="button" class="btn" id="toggle-provider-btn" aria-expanded="false" aria-controls="provider-fold">+ API 模型</button>
    </div>
    <div class="chips" id="seats-chips"></div>
    <div class="fold" id="effort-fold" aria-hidden="true"><div class="fold-in"><div class="eff-bar" id="effort-bar"></div></div></div>
    <div class="fold" id="provider-fold" aria-hidden="true"><div class="fold-in"><div class="form" id="provider-form">
      <div class="row">
        <select class="grow" id="prov-preset" title="选择内置或插件供应商预设" aria-label="供应商预设"></select>
        <button type="button" class="btn" id="prov-imp-tgl" aria-expanded="false" aria-controls="prov-imp-fold">导入插件</button>
      </div>
      <div class="fold" id="prov-imp-fold" aria-hidden="true"><div class="fold-in">
        <div class="row" style="flex-direction:column;align-items:stretch;gap:5px;">
          <textarea id="prov-imp-txt" aria-label="供应商插件 JSON 内容" placeholder="粘贴 Magpie 风格 JSON 插件（含 id/name/baseUrl/protocol/models，支持数组）"></textarea>
          <button type="button" class="btn primary" id="prov-imp-btn">安装 JSON 插件</button>
        </div>
      </div></div>
      <div class="row">
        <input type="text" class="grow" id="prov-label" aria-label="供应商显示名" placeholder="显示名（如 DeepSeek-R1）" />
        <select id="prov-proto" aria-label="API 协议">
          <option value="openai">OpenAI 兼容</option>
          <option value="anthropic">Anthropic</option>
          <option value="gemini">Gemini</option>
        </select>
      </div>
      <input type="text" id="prov-url" aria-label="API Base URL" placeholder="Base URL（如 https://api.deepseek.com）" />
      <div class="row">
        <select class="grow" id="prov-m-pick" title="选择预设或已拉取的模型" aria-label="选择已拉取模型"></select>
        <button type="button" class="btn" id="prov-fetch" title="从 /models 自动拉取模型列表">拉取</button>
      </div>
      <div class="row">
        <input type="text" class="grow" id="prov-mid" aria-label="模型 ID" placeholder="或手动输入 Model ID（如 deepseek-chat）" />
        <select id="prov-eff" aria-label="思考强度">
          <option value="auto">思考强度: 默认</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </div>
      <input type="password" id="prov-key" aria-label="API Key" placeholder="输入 API Key（仅存本地 secrets.json）" />
      <div class="row">
        <button type="button" class="btn" id="prov-test">测试连接</button>
        <button type="button" class="btn" id="prov-probe" title="发送轻量流式探测（max_tokens=64），检测 SSE / TTFT / TTFC / reasoning_effort">探针</button>
        <button type="button" class="btn primary grow" id="prov-save">保存并加入圆桌</button>
        <button type="button" class="btn warn hidden" id="prov-del">删除</button>
      </div>
    </div></div></div>
  </div>

  <div class="rhint hidden" id="reset-hint-bar">
    <span class="grow" id="reset-hint-text"></span>
    <button type="button" class="btn warn" id="btn-reset-now" style="padding:3px 8px;">重开空白</button>
    <button type="button" class="btn" id="btn-reset-dismiss" style="padding:3px 7px;">忽略</button>
  </div>
  <div class="card" id="metrics-card">
    <div class="row" style="margin-bottom:6px;">
      <span class="label" id="metrics-label" style="margin:0;">消耗计步器（原生 + 外部 API）</span>
      <div class="row" style="gap:5px;"><span class="hint" id="brief-lock-label" style="margin:0;">简报锁</span><div class="seg" id="brief-limit-seg" role="group" aria-label="简报字数上限"><button type="button" data-limit="1800" aria-pressed="false">1800</button><button type="button" data-limit="3000" aria-pressed="false">3000</button></div></div>
    </div>
    <div class="metrics" id="metrics-grid">
      <div class="metric"><div class="metric-val" id="m-rounds">0</div><div class="metric-k" id="mk-rounds">交互轮次</div></div>
      <div class="metric"><div class="metric-val" id="m-claude">0/0</div><div class="metric-k" id="mk-claude">原生/API</div></div>
      <div class="metric"><div class="metric-val" id="m-chars">0</div><div class="metric-k" id="mk-chars">累计字数</div></div>
      <div class="metric"><div class="metric-val" id="m-tokens">~0</div><div class="metric-k" id="mk-tokens">估算 tok</div></div>
    </div>
    <div class="row" style="margin-top:10px;">
      <button type="button" class="btn primary grow" id="btn-evaluate">发起圆桌评估</button>
      <button type="button" class="btn" id="btn-reset">重开空白</button>
      <button type="button" class="btn warn" id="btn-pause" disabled>暂停</button>
    </div>
    <div class="row hidden" id="round-actions-row" style="margin-top:6px;">
      <button type="button" class="btn primary grow" id="btn-next-round">▶ 继续下一轮</button>
      <button type="button" class="btn" id="btn-auto-cons">⚡ 自动辩至共识</button>
    </div>
    <div class="row" id="interject-row" style="margin-top:8px;">
      <input type="text" class="grow" id="interject-input" aria-label="插话纠偏或补充约束" placeholder="插话纠偏：输入补充约束或新要求..." />
      <button type="button" class="btn" id="btn-interject">注入</button>
    </div>
    <div class="chips hidden" id="interject-chips"></div>
    <div class="toast" id="toast-bar"></div>
  </div>

  <div class="error-box hidden" id="error-box"></div>

  <div class="card hidden" id="conclusion-card">
    <div class="row" style="margin-bottom:6px;">
      <h2 class="section-title" id="concl-title" style="margin:0;">最新会诊结论</h2>
      <div class="row" style="gap:6px;">
        <button type="button" class="btn" id="btn-copy">复制纪要</button>
        <button type="button" class="btn primary" id="btn-execute">按共识执行</button>
      </div>
    </div>
    <p class="summary-text" id="conclusion-summary">暂无结论</p>
    <div id="blindspots-wrap" class="hidden" style="margin-top:8px;">
      <div class="section-title" id="blindspots-title">顾问指出的盲区与反例</div>
      <ul class="clean" id="blindspots-list"></ul>
    </div>
    <div id="decisions-wrap" class="hidden" style="margin-top:8px;">
      <div class="section-title" id="decisions-title">待你拍板的取舍项</div>
      <ul class="clean" id="decisions-list"></ul>
    </div>
  </div>

  <div class="card hidden" id="stream-card">
    <div class="row" style="margin-bottom:8px;">
      <span class="hint" style="margin:0;"><span id="bypass-prefix">外部提示词隔离：</span><b id="bypass-label">已开启(默认)</b></span>
      <button type="button" class="btn" id="btn-bypass">切换保护</button>
    </div>
    <div class="row" style="margin-bottom:8px;">
      <h2 class="section-title" id="stream-title" style="margin:0;">多模型圆桌会诊流</h2>
      <select id="session-select" class="hidden" aria-label="切换会诊会话" style="max-width:170px; padding:3px 6px; font-size:11.5px;"></select>
    </div>
    <div class="stream" id="stream-list"></div>
  </div>
</div>
`;

export const PANEL_HELPER_JS = `
  function applyHostContext(ctx) {
    if (!ctx) return;
    if (ctx.theme === "light" || ctx.theme === "dark") {
      document.documentElement.setAttribute("data-theme", ctx.theme);
      document.documentElement.style.colorScheme = ctx.theme;
    }
    const vars = ctx.styles && ctx.styles.variables;
    if (vars && typeof vars === "object") {
      for (const [k, v] of Object.entries(vars)) {
        if (typeof v === "string" && v) document.documentElement.style.setProperty(k, v);
      }
    }
  }
  function parseFam(name) {
    const raw = String(name || "").trim();
    const m = /^(.*?)\\s*\\((High|Medium|Low|XHigh)\\)\\s*$/i.exec(raw);
    return m ? { family: m[1].trim(), effort: m[2] } : { family: raw, effort: "默认" };
  }
  function groupFamilies(models) {
    const map = new Map();
    const order = { Low: 1, Medium: 2, High: 3, XHigh: 4, "默认": 5 };
    for (const raw of models || []) {
      const p = parseFam(raw);
      if (!p.family) continue;
      if (!map.has(p.family)) map.set(p.family, []);
      const list = map.get(p.family);
      if (!list.some((x) => x.model === raw)) list.push({ model: raw, effort: p.effort });
    }
    return [...map.entries()].map(([family, variants]) => ({
      family,
      variants: variants.sort((a, b) => (order[a.effort] || 9) - (order[b.effort] || 9)),
    }));
  }
  function seatLabel(sid, providers) {
    if (sid.startsWith("ext:")) {
      const p = (providers || []).find((x) => x.id === sid.slice(4));
      return p ? p.label : sid.slice(4);
    }
    return sid.replace(/^native:/, "");
  }
  function syncDatalist(sel, models, currentVal, strictList = false, loc = "zh-CN") {
    if (!sel) return;
    const base = Array.isArray(models) ? models : [];
    const rawList = strictList && base.length > 0 ? base : [...(currentVal ? [currentVal] : []), ...base];
    const list = [...new Set(rawList.map((m) => String(m || "").trim()).filter(Boolean))];
    sel.innerHTML = "";
    if (!list.length) {
      const opt = document.createElement("option"); opt.value = ""; opt.textContent = uiT(loc, "provPickEmpty"); sel.appendChild(opt); return;
    }
    for (const m of list) { const opt = document.createElement("option"); opt.value = m; opt.textContent = m; sel.appendChild(opt); }
    if (currentVal && list.includes(currentVal)) sel.value = currentVal;
    else if (list.length > 0) sel.value = list[0];
  }
  function resolveExtList(prov, presets) {
    const saved = Array.isArray(prov?.availableModels) ? prov.availableModels.map((m) => String(m || "").trim()).filter(Boolean) : [];
    if (saved.length > 0) return [...new Set([prov?.modelId, ...saved].map((m) => String(m || "").trim()).filter(Boolean))];
    const b = String(prov?.baseUrl || "").trim().replace(/\\/+$/, "").toLowerCase();
    const match = b ? (presets || []).find((x) => { const pb = String(x.baseUrl || "").trim().replace(/\\/+$/, "").toLowerCase(); return pb && (b === pb || b.startsWith(pb + "/") || pb.startsWith(b + "/")); }) : null;
    const pre = Array.isArray(match?.models) ? match.models : [];
    return [...new Set([prov?.modelId, ...pre].map((m) => String(m || "").trim()).filter(Boolean))];
  }
  function renderInterjectChips(box, items, onClear, loc = "zh-CN") {
    box.innerHTML = "";
    const arr = Array.isArray(items) ? items.filter(Boolean) : [];
    box.classList.toggle("hidden", arr.length === 0);
    if (!arr.length) return;
    for (const item of arr) { const sp = document.createElement("span"); sp.className = "badge"; sp.textContent = uiT(loc, "interjectPendingPrefix") + item; box.appendChild(sp); }
    const clr = document.createElement("button"); clr.type = "button"; clr.className = "btn"; clr.style.padding = "2px 6px"; clr.textContent = uiT(loc, "interjectClearBtn"); clr.onclick = onClear; box.appendChild(clr);
  }
  function syncPresetSelect(sel, presets, loc = "zh-CN") {
    if (!sel) return;
    const list = Array.isArray(presets) ? presets : [];
    const sig = loc + ":" + JSON.stringify(list.map((p) => [p.id, p.label, p.source]));
    if (sel.dataset.sig === sig) return;
    sel.dataset.sig = sig;
    const cur = sel.value || "deepseek";
    sel.innerHTML = "";
    for (const p of list) {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.label + (p.source === "plugin" ? uiT(loc, "pluginSuffix") : "");
      sel.appendChild(opt);
    }
    if (list.some((p) => p.id === cur)) sel.value = cur;
  }
`;
