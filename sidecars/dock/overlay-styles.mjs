import { OVERLAY_PROFILES_HTML } from "./overlay-profiles.mjs";

/**
 * Browser-inlined Shadow DOM CSS builder for the floating composer dock drawer.
 * Exported as a runtime JS snippet so buildOverlayRuntimeCode embeds it directly inside the browser IIFE.
 */

export const OVERLAY_CSS_RUNTIME_FN = `const buildOverlayCss = ({ width, bg, card, fg, muted, bd }) =>
  ".win{position:fixed;width:" + width + "px;max-width:calc(100vw - 24px);max-height:76vh;display:flex;flex-direction:column;gap:8px;padding:11px;border-radius:12px;background:" + bg + ";color:" + fg + ";border:1px solid " + bd + ";box-shadow:0 16px 42px rgba(0,0,0,0.45);backdrop-filter:blur(16px);font-size:12px;line-height:1.45;pointer-events:auto;overflow-y:auto;transition:width 180ms cubic-bezier(0.22,1,0.36,1);}" +
  ".drag-hdr{cursor:grab;user-select:none;touch-action:none;flex-wrap:nowrap;gap:6px;}" +
  ".drag-hdr.dragging{cursor:grabbing;}" +
  ".drag-grip{opacity:0.45;font-size:11px;letter-spacing:-1px;flex-shrink:0;}" +
  ".hdr-l{display:inline-flex;align-items:center;gap:5px;min-width:0;overflow:hidden;flex:1 1 auto;white-space:nowrap;}" +
  ".hdr-r{display:inline-flex;align-items:center;gap:3px;flex-shrink:0;white-space:nowrap;}" +
  "#d-title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}#d-phase{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:96px;}" +
  "#d-den button{padding:2px 6px;font-size:11px;min-width:34px;}#d-lang{min-width:26px;text-align:center;}" +
  ".row{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;}" +
  ".card{background:" + card + ";border:1px solid " + bd + ";border-radius:9px;padding:8px 10px;}" +
  ".seg{display:inline-flex;background:" + bg + ";border:1px solid " + bd + ";border-radius:7px;padding:2px;gap:2px;}" +
  ".seg.full{display:grid;grid-template-columns:repeat(3,1fr);width:100%;}" +
  ".seg.two{display:grid;grid-template-columns:repeat(2,1fr);width:100%;}" +
  ".seg button{border:0;background:transparent;color:" + muted + ";padding:4px 8px;border-radius:5px;font-size:11.5px;font-weight:600;cursor:pointer;font-family:inherit;}" +
  ".seg button.on{background:#60a5fa;color:#0b111e;}" +
  ".btn{border:1px solid " + bd + ";background:" + bg + ";color:" + fg + ";border-radius:7px;padding:5px 9px;font-size:11.5px;font-weight:600;cursor:pointer;font-family:inherit;white-space:nowrap;}" +
  ".btn.pri{background:#60a5fa;color:#0b111e;border-color:transparent;}" +
  ".btn.ok{background:#34d399;color:#052e16;border-color:transparent;}" +
  ".btn.warn{border-color:#fbbf24;color:#fbbf24;}" +
  ".btn.on{border-color:#60a5fa;color:#93c5fd;background:rgba(96,165,250,0.14);}" +
  ".btn:disabled{opacity:0.45;cursor:not-allowed;}" +
  ".ib{border:0;background:transparent;color:" + muted + ";cursor:pointer;font-size:13px;padding:2px 5px;border-radius:5px;}" +
  ".ib.on{color:#60a5fa;background:rgba(96,165,250,0.14);}" +
  "button:focus-visible,select:focus-visible,input:focus-visible,textarea:focus-visible,.win:focus-visible{outline:2px solid #60a5fa;outline-offset:2px;}" +
  "select,input,textarea{background:" + bg + ";color:" + fg + ";border:1px solid " + bd + ";border-radius:7px;padding:5px 7px;font-size:11.5px;font-family:inherit;min-width:0;}" +
  "textarea{resize:vertical;min-height:54px;}" +
  ".grow{flex:1;min-width:0;}.hint{font-size:11px;color:" + muted + ";}" +
  ".chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;}" +
  ".s-chip{display:inline-flex;align-items:stretch;border-radius:8px;border:1px solid " + bd + ";background:" + bg + ";color:" + fg + ";overflow:hidden;transition:border-color 150ms ease,background 150ms ease;}" +
  ".s-chip.on{border-color:#60a5fa;background:rgba(96,165,250,0.14);color:#93c5fd;}" +
  ".s-chip.ext.on{border-color:#34d399;background:rgba(52,211,153,0.13);color:#6ee7b7;}" +
  ".c-main{display:inline-flex;align-items:center;gap:5px;border:0;background:transparent;color:inherit;padding:4px 8px;font-size:11.5px;font-weight:600;cursor:pointer;font-family:inherit;}" +
  ".c-main:hover{background:rgba(148,163,184,0.1);}" +
  ".c-check{font-size:10.5px;opacity:0.9;line-height:1;}" +
  ".c-sub{display:inline-flex;align-items:center;gap:3px;border:0;border-left:1px solid " + bd + ";background:rgba(148,163,184,0.08);color:" + muted + ";padding:4px 7px;font-size:10.5px;font-weight:600;cursor:pointer;font-family:inherit;transition:background 140ms ease,color 140ms ease;}" +
  ".c-sub:hover{background:rgba(148,163,184,0.16);color:" + fg + ";}" +
  ".s-chip.on .c-sub{border-left-color:rgba(96,165,250,0.32);color:#bfdbfe;}" +
  ".s-chip.ext.on .c-sub{border-left-color:rgba(52,211,153,0.32);color:#a7f3d0;}" +
  ".c-sub.open{background:rgba(96,165,250,0.24);color:#eff6ff;}" +
  ".caret{display:inline-block;transition:transform 180ms ease;font-size:10px;line-height:1;}" +
  ".c-sub.open .caret{transform:rotate(180deg);}" +
  ".fold{display:grid;grid-template-rows:0fr;opacity:0;margin-top:0;pointer-events:none;transition:grid-template-rows 210ms cubic-bezier(0.22,1,0.36,1),opacity 160ms ease,margin-top 210ms cubic-bezier(0.22,1,0.36,1);}" +
  ".fold.open{grid-template-rows:1fr;opacity:1;margin-top:7px;pointer-events:auto;}" +
  ".fold-in{overflow:hidden;min-height:0;}" +
  ".fold.open>.fold-in{overflow:visible;}" +
  ".eff-bar{display:inline-flex;align-items:center;justify-content:flex-start;gap:7px;padding:5px 7px;border-radius:7px;background:" + bg + ";border:1px solid " + bd + ";max-width:100%;flex-wrap:wrap;transition:margin-left 160ms cubic-bezier(0.22,1,0.36,1);}" +
  ".c-sub-txt{max-width:92px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:inline-block;}" +
  ".stats{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;text-align:center;margin-top:6px;}" +
  ".st{background:" + bg + ";border-radius:6px;padding:4px;font-size:10.5px;color:" + muted + ";}.st b{display:block;font-size:12px;color:" + fg + ";}" +
  ".form{display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:8px;background:" + bg + ";border:1px solid " + bd + ";}" +
  ".stream{display:flex;flex-direction:column;gap:6px;max-height:190px;overflow-y:auto;}" +
  ".msg{background:" + bg + ";border:1px solid " + bd + ";border-left:3px solid #60a5fa;border-radius:7px;padding:6px 8px;font-size:11.5px;white-space:pre-wrap;word-break:break-word;}" +
  ".msg.opus{border-left-color:#fbbf24;}.msg.sonnet{border-left-color:#a78bfa;}.msg.external{border-left-color:#34d399;}.msg.user{border-left-color:#38bdf8;}" +
  ".rhint{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border-radius:8px;border:1px solid rgba(251,191,36,0.45);background:rgba(251,191,36,0.1);color:#fde68a;font-size:11px;}" +
  ".hidden{display:none!important;}";`;

export const OVERLAY_SHELL_HTML = `'<style id="d-sty"></style>' +
  '<div class="win" id="d-win" role="dialog" aria-modal="false" aria-label="圆桌顾问控制面板" tabindex="-1">' +
  '  <div class="row drag-hdr" id="d-hdr" title="按住拖动位置，双击恢复默认">' +
  '    <div class="hdr-l"><span class="drag-grip">⋮⋮</span><b id="d-title">✦ 圆桌顾问</b><span id="d-phase" style="font-size:11px;padding:1px 7px;border-radius:999px;border:1px solid #94a3b8;color:#94a3b8;">待命中</span></div>' +
  '    <div class="hdr-r">' +
  '      <div class="seg" id="d-den" role="group" aria-label="面板密度">' + ["compact:极简", "standard:标准", "detailed:完整"].map((x) => { const [k, v] = x.split(":"); return '<button type="button" data-d="' + k + '" aria-pressed="false">' + v + "</button>"; }).join("") + "</div>" +
  '      <button type="button" id="d-lang" class="ib" title="切换界面语言 / Switch to English" aria-label="切换为英文界面">EN</button>' +
  '      <button type="button" id="d-cfg" class="ib" title="提示词与辩论策略" aria-label="提示词与辩论策略" aria-expanded="false" aria-controls="d-prof-fold">⚙</button>' +
  '      <button type="button" id="d-pin" class="ib" title="固定浮窗" aria-label="固定浮窗" aria-pressed="false">📌</button>' +
  '      <button type="button" id="d-cls" class="ib" title="关闭" aria-label="关闭圆桌顾问面板">✕</button>' +
  "    </div>" +
  "  </div>" +
  ${JSON.stringify(OVERLAY_PROFILES_HTML)} +
  '  <div class="card">' +
  '    <div class="seg full" id="d-mode" role="group" aria-label="介入档位">' + ["off:关闭", "guided:询问", "auto:自动"].map((x) => { const [k, v] = x.split(":"); return '<button type="button" data-m="' + k + '" aria-pressed="false">' + v + "</button>"; }).join("") + "</div>" +
  '    <div class="hint" id="d-mhint" style="margin-top:5px;"></div>' +
  '    <div class="seg two" id="d-cad" role="group" aria-label="推进节奏" style="margin-top:6px;">' +
  [["auto_consensus", "自动多轮（辩至共识）"], ["step_manual", "手动逐轮（逐轮拍板）"]].map(([k, v]) => '<button type="button" data-c="' + k + '" aria-pressed="false">' + v + "</button>").join("") +
  "    </div>" +
  '    <div class="row" style="margin-top:7px;"><span style="display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;min-width:0;"><span class="hint" id="d-seats-hint">参会席位（点左侧开关 · 点右侧选强度）</span><span id="dp-rec" style="font-size:10.5px;padding:1px 6px;border-radius:999px;border:1px solid rgba(148,163,184,0.3);color:#94a3b8;white-space:nowrap;">推荐 2–3 席</span></span><button type="button" class="btn" id="d-ptgl" aria-expanded="false" aria-controls="d-prov-fold">+ API 模型</button></div>' +
  '    <div class="chips" id="d-seats"></div>' +
  '    <div class="fold" id="d-eff-fold" aria-hidden="true"><div class="fold-in" id="d-eff-in"></div></div>' +
  '    <div class="fold" id="d-prov-fold" aria-hidden="true"><div class="fold-in"><div class="form" id="d-pform">' +
  '      <div class="row"><select class="grow" id="p-preset" title="选择内置或插件供应商预设" aria-label="供应商预设"></select><button type="button" class="btn" id="p-imp-tgl" aria-expanded="false" aria-controls="p-imp-fold">导入插件</button></div>' +
  '      <div class="fold" id="p-imp-fold" aria-hidden="true"><div class="fold-in"><div class="row" style="flex-direction:column;align-items:stretch;gap:5px;padding-bottom:2px;">' +
  '        <textarea id="p-imp-txt" aria-label="供应商插件 JSON 内容" placeholder="粘贴 Magpie 风格 JSON 插件（含 id/name/baseUrl/protocol/models，支持数组）"></textarea>' +
  '        <div class="row"><button type="button" class="btn pri grow" id="p-imp-btn">安装 JSON 插件</button></div>' +
  "      </div></div></div>" +
  '      <div class="row"><input class="grow" id="p-lbl" aria-label="供应商显示名" placeholder="显示名（如 DeepSeek-R1）" />' +
  '      <select id="p-proto" aria-label="API 协议"><option value="openai">OpenAI兼容</option><option value="anthropic">Anthropic</option><option value="gemini">Gemini</option></select></div>' +
  '      <input id="p-url" aria-label="API Base URL" placeholder="Base URL（如 https://api.deepseek.com）" />' +
  '      <div class="row"><select class="grow" id="p-m-pick" title="选择预设或已拉取的模型" aria-label="选择已拉取模型"></select><button type="button" class="btn" id="p-fet" title="从 /models 自动拉取模型列表">拉取</button></div>' +
  '      <div class="row"><input class="grow" id="p-mid" aria-label="模型 ID" placeholder="或手动输入 Model ID（如 deepseek-chat）" />' +
  '      <select id="p-eff" aria-label="思考强度"><option value="auto">默认</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>' +
  '      <input type="password" id="p-key" aria-label="API Key" placeholder="输入 API Key（仅存本地 secrets.json）" />' +
  '      <div class="row"><button type="button" class="btn" id="p-tst">测试</button><button type="button" class="btn" id="p-prb" title="轻量流式推理探针 (max_tokens=64)">探针</button><button type="button" class="btn pri grow" id="p-sav">保存并加入圆桌</button><button type="button" class="btn warn hidden" id="p-del">删除</button></div>' +
  "    </div></div></div>" +
  "  </div>" +
  '  <div class="rhint hidden" id="d-rst-hint"><span class="grow" id="d-rst-txt"></span><button type="button" class="btn warn" id="d-rst-now" style="padding:3px 7px;">重开</button><button type="button" class="ib" id="d-rst-dis" title="忽略本次提示" aria-label="忽略本次重开提示">✕</button></div>' +
  '  <div class="row hidden" id="d-cmp-act"><button type="button" class="btn pri grow" id="d-eval-cmp">评估</button><button type="button" class="btn" id="d-rst-cmp">重开</button></div>' +
  '  <div class="card" id="d-met-card">' +
  '    <div class="row"><span class="hint" id="d-maxr">消耗计步器</span><div class="row" style="gap:4px;"><span class="hint" id="d-brf-lbl">简报锁</span><div class="seg" id="d-brf-seg" role="group" aria-label="简报字数上限"><button type="button" data-b="1800" aria-pressed="false">1800</button><button type="button" data-b="3000" aria-pressed="false">3000</button></div></div></div>' +
  '    <div class="stats" id="d-stats"></div>' +
  '    <div class="row" style="margin-top:8px;"><button type="button" class="btn pri grow" id="d-eval">评估</button><button type="button" class="btn" id="d-rst">重开</button><button type="button" class="btn warn" id="d-pse">暂停</button></div>' +
  '    <div class="row hidden" id="d-ract" style="margin-top:6px;"><button type="button" class="btn ok grow" id="d-next">▶ 继续下一轮交锋</button><button type="button" class="btn pri" id="d-autocons">⚡ 自动辩至共识</button><button type="button" class="btn warn" id="d-finish">✓ 立即收口</button></div>' +
  '    <div class="row" style="margin-top:6px;"><input class="grow" id="d-inj-inp" aria-label="插话纠偏或补充约束" placeholder="插话纠偏或补充约束..." /><button type="button" class="btn" id="d-inj-btn">注入</button></div>' +
  '    <div class="hint hidden" id="d-toast" style="margin-top:5px;"></div>' +
  "  </div>" +
  '  <div class="card hidden" id="d-concl-card"></div>' +
  '  <div class="card hidden" id="d-strm-card"></div>' +
  "</div>"`;

export const OVERLAY_HELPERS_RUNTIME_FN = `
    const NON_MAIN = '[data-side-panel-composer], [data-testid="side-question-tab-content"], [data-testid="subagent-tab-composer"], [data-testid="voice-dock-composer"]';
    const MODE_TEXT = { off: "关闭", guided: "询问", auto: "自动" };
    const MODE_DESC = {
      off: "已关闭：全程仅主模型推进，0 外部/Claude 消耗。",
      guided: "询问：高杠杆节点先亮简报等你点头。",
      auto: "自动：高杠杆节点自动拉起参会席位讨论。",
    };
    const PHASE_MAP = {
      IDLE: ["待命中", "#94a3b8"],
      AWAITING_APPROVAL: ["等待确认", "#60a5fa"],
      DEBATING: ["讨论中", "#fbbf24"],
      ROUND_PAUSED: ["本轮待推进", "#38bdf8"],
      PAUSING: ["暂停收口中", "#fbbf24"],
      SLEEPING: ["休眠 · 0消耗", "#34d399"],
      ERROR: ["模型/额度异常", "#f87171"],
    };
    const isDark = () => {
      if (document.documentElement.classList.contains("dark")) return true;
      if (document.documentElement.getAttribute("data-theme") === "light") return false;
      try {
        const m = String(getComputedStyle(document.body).backgroundColor || "").match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
        if (m) return (0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]) < 140;
      } catch {}
      return true;
    };
    const readConvId = () => {
      const m = String(window.location.href || "").match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      return m ? m[0] : "";
    };
    const findComposerBox = () => {
      for (const el of document.querySelectorAll('[data-testid="agent-input-box"], .surface-composer-card')) {
        if (el.closest(NON_MAIN)) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 80 && r.height > 20) return el;
      }
      return null;
    };
    const findFastAnchorRect = (box) => {
      if (!box || typeof box.getBoundingClientRect !== "function") return null;
      const br = box.getBoundingClientRect();
      const midY = br.top + br.height * 0.45;
      const minX = br.left + br.width * 0.45;
      let best = null;
      if (typeof box.querySelector === "function") {
        const footerR = box.querySelector('.agy-composer-footer > div:last-child');
        const fr = footerR && typeof footerR.getBoundingClientRect === "function" ? footerR.getBoundingClientRect() : null;
        if (fr && fr.width > 0 && fr.height > 0 && fr.left >= minX && fr.top >= midY && fr.height <= 48) best = fr;
      }
      if (typeof box.querySelectorAll === "function") {
        for (const b of box.querySelectorAll('button, [role="button"]')) {
          if (b.closest && b.closest(NON_MAIN)) continue;
          const r = b.getBoundingClientRect();
          if (!r || r.width <= 0 || r.height <= 0 || r.height > 44 || r.top < midY || r.left < minX) continue;
          const t = String(b.textContent || "").trim();
          if (/^(?:极速|标准|平衡|严谨|安全|询问|自动|每次|(?:Turbo|Fast|Standard|Balanced|Safe|Strict)\b)/i.test(t)) {
            if (!best || r.left < best.left) best = r;
          }
        }
      }
      return best;
    };
    const copyText = async (text) => {
      try { await navigator.clipboard.writeText(text); return true; } catch {
        try {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.style.cssText = "position:fixed;left:-9999px;opacity:0;";
          document.body.appendChild(ta);
          ta.select();
          const ok = document.execCommand("copy");
          ta.remove();
          return ok;
        } catch { return false; }
      }
    };
    const parseFam = (name) => {
      const raw = String(name || "").trim();
      const m = /^(.*?)\\s*\\((High|Medium|Low|XHigh)\\)\\s*$/i.exec(raw);
      return m ? { family: m[1].trim(), effort: m[2] } : { family: raw, effort: "默认" };
    };
    const groupFamilies = (models) => {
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
        family, variants: variants.sort((a, b) => (order[a.effort] || 9) - (order[b.effort] || 9)),
      }));
    };
    const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const DRAG_KEY = "agy-council-dock-pos";
    const loadDragPos = () => {
      try {
        const p = JSON.parse(window.localStorage && window.localStorage.getItem(DRAG_KEY) || "null");
        return p && Number.isFinite(p.left) && Number.isFinite(p.bottom) ? { left: p.left, bottom: p.bottom } : null;
      } catch { return null; }
    };
    const saveDragPos = (pos) => {
      try {
        if (!window.localStorage) return;
        if (pos) window.localStorage.setItem(DRAG_KEY, JSON.stringify(pos));
        else window.localStorage.removeItem(DRAG_KEY);
      } catch {}
    };
    const syncModelPicker = (sel, models, currentVal, strictList = false, loc = "zh-CN") => {
      if (!sel) return;
      const base = Array.isArray(models) ? models : [];
      const rawList = strictList && base.length > 0 ? base : [...(currentVal ? [currentVal] : []), ...base];
      const list = [...new Set(rawList.map((m) => String(m || "").trim()).filter(Boolean))];
      sel.innerHTML = list.length
        ? list.map((m) => '<option value="' + esc(m) + '">' + esc(m) + "</option>").join("")
        : '<option value="">' + esc(uiT(loc, "provPickEmpty")) + "</option>";
      if (currentVal && list.includes(currentVal)) sel.value = currentVal;
      else if (list.length > 0) sel.value = list[0];
    };
    const shortExtModel = (m) => {
      const s = String(m || "API").trim().split("/").pop();
      return s.replace(/^(deepseek|claude|moonshot|gemini|qwen)-/i, "");
    };
    const matchPresetByBase = (presets, baseUrl) => {
      const b = String(baseUrl || "").trim().replace(/\\/+$/, "").toLowerCase();
      if (!b) return null;
      return (presets || []).find((x) => {
        const pb = String(x.baseUrl || "").trim().replace(/\\/+$/, "").toLowerCase();
        return pb && (b === pb || b.startsWith(pb + "/") || pb.startsWith(b + "/"));
      }) || null;
    };
    const resolveExtModels = (prov, presets) => {
      const saved = Array.isArray(prov?.availableModels) ? prov.availableModels.map((m) => String(m || "").trim()).filter(Boolean) : [];
      if (saved.length > 0) return [...new Set([prov?.modelId, ...saved].map((m) => String(m || "").trim()).filter(Boolean))];
      const match = matchPresetByBase(presets, prov?.baseUrl);
      const pre = Array.isArray(match?.models) ? match.models : [];
      return [...new Set([prov?.modelId, ...pre].map((m) => String(m || "").trim()).filter(Boolean))];
    };
    const buildDrawerSig = (dark, cfg, sess, pinned, ui) => {
      const rounds = Array.isArray(sess.rounds) ? sess.rounds : [];
      const lastR = rounds.length ? rounds[rounds.length - 1].id : 0;
      const c = sess.conclusion || {};
      return JSON.stringify([dark, cfg, sess.phase, sess.roundCount, lastR, sess.claudeReplies, sess.externalReplies, sess.estClaudeTokens, sess.estExternalTokens, sess.topicSummary, sess.lastError, sess.pauseRequested, sess.modelChangedPending, sess.pendingUserInterjection, sess.resetHint, c.summary, (c.blindSpots || []).length, (c.pendingDecisions || []).length, pinned, ui]);
    };
    const renderExtTrayHtml = (prov, presets, loc = "zh-CN") => {
      const models = resolveExtModels(prov, presets);
      const curEff = String(prov.effort || "auto").toLowerCase();
      const effSeg = '<div class="seg" style="flex-shrink:0;">' + [["auto", uiT(loc, "effortDefault")],["low","Low"],["medium","Med"],["high","High"]].map(([v,l]) => '<button type="button" data-ext-eff="' + v + '" data-ext-id="' + esc(prov.id) + '" class="' + (curEff === v ? "on" : "") + '">' + esc(l) + "</button>").join("") + "</div>";
      const picker = models.length > 6
        ? '<select class="grow" id="d-ext-sel" data-ext-id="' + esc(prov.id) + '" style="max-width:190px;">' + models.map((m) => '<option value="' + esc(m) + '"' + (m === prov.modelId ? " selected" : "") + ">" + esc(m) + "</option>").join("") + "</select>"
        : '<div class="seg" style="flex-wrap:wrap;">' + models.map((m) => '<button type="button" data-ext-mod="' + esc(m) + '" data-ext-id="' + esc(prov.id) + '" class="' + (m === prov.modelId ? "on" : "") + '">' + esc(shortExtModel(m)) + "</button>").join("") + "</div>";
      return '<div class="eff-bar" style="flex-direction:column;align-items:stretch;gap:5px;"><div style="display:flex;align-items:center;gap:5px;">' + picker + '<button type="button" class="btn" data-ext-fetch="' + esc(prov.id) + '" title="' + esc(uiT(loc, "extFetchTitle")) + '">↻</button><button type="button" class="btn" data-ext-cfg="' + esc(prov.id) + '" title="' + esc(uiT(loc, "extCfgTitle")) + '">⚙</button></div><div style="display:flex;align-items:center;gap:6px;"><span class="hint">' + esc(uiT(loc, "effortLabel")) + "</span>" + effSeg + "</div></div>";
    };
    const alignTrayUnderChip = (seatsEl, effIn) => {
      const bar = effIn && effIn.querySelector && effIn.querySelector(".eff-bar");
      const sub = seatsEl && seatsEl.querySelector && seatsEl.querySelector(".c-sub.open");
      const chip = sub && sub.parentElement;
      if (!bar || !chip || !chip.getBoundingClientRect || !seatsEl.getBoundingClientRect) return;
      const cr = chip.getBoundingClientRect(), rr = seatsEl.getBoundingClientRect();
      const bw = (bar.getBoundingClientRect && bar.getBoundingClientRect().width) || 195;
      bar.style.marginLeft = Math.round(Math.max(0, Math.min(Math.max(0, rr.width - bw), cr.left - rr.left))) + "px";
    };
    const runActionSubmit = async (submitFn, closeFn, isPinned, prompt) => {
      if (await submitFn(prompt) && !isPinned) closeFn();
    };
    const renderNativeSeatsHtml = (groups, seats, famEffortMem, activeFamily, loc = "zh-CN") => groups.map((g) => {
      const selVar = g.variants.find((v) => seats.includes("native:" + v.model));
      const memModel = famEffortMem[g.family] || g.variants[g.variants.length - 1]?.model || "";
      const curEff = selVar ? selVar.effort : parseFam(memModel).effort;
      return '<div class="s-chip ' + (selVar ? "on" : "") + '"><button type="button" class="c-main" aria-pressed="' + (selVar ? "true" : "false") + '" data-fam-toggle="' + esc(g.family) + '" data-def="' + esc(memModel) + '" title="' + esc(uiT(loc, "seatToggleTitle")) + '"><span class="c-check">' + (selVar ? "✓" : "○") + "</span><span>" + esc(g.family.replace(/^Claude\\s+/i, "")) + '</span></button><button type="button" class="c-sub ' + (activeFamily === g.family ? "open" : "") + '" aria-expanded="' + (activeFamily === g.family ? "true" : "false") + '" aria-controls="d-eff-fold" data-fam-eff="' + esc(g.family) + '" title="' + esc(uiT(loc, "seatEffortTitle")) + '"><span>' + esc(curEff === "默认" ? uiT(loc, "effortDefault") : curEff) + '</span><span class="caret">▾</span></button></div>';
    }).join("");
    const renderExtSeatsHtml = (extProviders, seats, activeExtId, loc = "zh-CN") => extProviders.map((p) => {
      const isExtOn = seats.includes("ext:" + p.id);
      return '<div class="s-chip ext ' + (isExtOn ? "on" : "") + '"><button type="button" class="c-main" aria-pressed="' + (isExtOn ? "true" : "false") + '" data-ext-toggle="' + esc(p.id) + '" title="' + esc(uiT(loc, "extToggleTitle")) + '"><span class="c-check">' + (isExtOn ? "✓" : "○") + "</span><span>" + esc(p.label) + '</span></button><button type="button" class="c-sub ' + (activeExtId === p.id ? "open" : "") + '" aria-expanded="' + (activeExtId === p.id ? "true" : "false") + '" aria-controls="d-eff-fold" data-ext-edit="' + esc(p.id) + '" title="' + esc(uiT(loc, "extEditTitle")) + '"><span class="c-sub-txt">' + esc(shortExtModel(p.modelId) + (p.effort && p.effort !== "auto" ? " · " + p.effort : "")) + '</span><span class="caret">▾</span></button></div>';
    }).join("");
    const renderStreamCardHtml = (cfg, sess, loc = "zh-CN") => {
      const rounds = Array.isArray(sess.rounds) ? sess.rounds : [];
      const byp = cfg.bypassArmorForAdvisor !== false;
      const body = rounds.length ? rounds.map((r) => { const cls = r.seatKind === "external" ? "external" : r.actor === "user" ? "user" : /sonnet/i.test(r.seatLabel || "") ? "sonnet" : r.actor === "claude" ? "opus" : ""; return '<div class="msg ' + cls + '"><b>#' + r.id + " · " + esc(r.seatLabel || r.actor) + "</b><br>" + esc(r.content) + "</div>"; }).join("") : '<div class="hint">' + esc(uiT(loc, "streamEmpty")) + "</div>";
      return '<div class="row" style="margin-bottom:6px;"><span class="hint">' + esc(uiT(loc, "bypassPrefix") + (byp ? uiT(loc, "bypassOnDock") : uiT(loc, "bypassOff"))) + '</span><button type="button" class="btn" id="d-byp">' + esc(byp ? uiT(loc, "bypassBtnProtected") : uiT(loc, "bypassBtnEnable")) + '</button></div><div class="hint" style="margin-bottom:5px;">' + esc(uiT(loc, "streamTitle")) + '</div><div class="stream">' + body + "</div>";
    };
    const bindHeaderDrag = (hdr, win, getPos, setPos, onReset, onApply) => {
      if (!hdr || !win || !hdr.addEventListener) return;
      let drag = null;
      hdr.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || (e.target && e.target.closest && e.target.closest("button,input,select,textarea"))) return;
        const wr = win.getBoundingClientRect();
        drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, sl: wr.left, sb: window.innerHeight - wr.bottom, w: wr.width || 392, h: wr.height || 340 };
        hdr.className = "row drag-hdr dragging";
        if (hdr.setPointerCapture) { try { hdr.setPointerCapture(e.pointerId); } catch {} }
        e.preventDefault();
      });
      hdr.addEventListener("pointermove", (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const left = Math.round(Math.max(8, Math.min(Math.max(8, window.innerWidth - drag.w - 8), drag.sl + (e.clientX - drag.sx))));
        const maxBot = Math.max(8, window.innerHeight - drag.h - 8);
        const bottom = Math.round(Math.max(8, Math.min(maxBot, drag.sb - (e.clientY - drag.sy))));
        const pos = { left, bottom };
        setPos(pos);
        onApply(pos);
      });
      const endDrag = (e) => {
        if (!drag || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
        drag = null;
        hdr.className = "row drag-hdr";
        saveDragPos(getPos());
      };
      hdr.addEventListener("pointerup", endDrag);
      hdr.addEventListener("pointercancel", endDrag);
      hdr.addEventListener("dblclick", (e) => {
        if (e.target && e.target.closest && e.target.closest("button,input,select,textarea")) return;
        setPos(null);
        saveDragPos(null);
        onReset();
      });
    };
    const fillPresetOptions = (sel, presets, lastSigRef, loc = "zh-CN") => {
      if (!sel) return;
      const list = Array.isArray(presets) ? presets : [];
      const sig = loc + ":" + JSON.stringify(list.map((p) => [p.id, p.label, p.source]));
      if (sig === lastSigRef.v) return;
      lastSigRef.v = sig;
      const cur = sel.value || "deepseek";
      sel.innerHTML = list.map((p) => '<option value="' + esc(p.id) + '">' + esc(p.label + (p.source === "plugin" ? uiT(loc, "pluginSuffix") : "")) + "</option>").join("");
      if (list.some((p) => p.id === cur)) sel.value = cur;
    };
    const applyPresetFields = (root, presets, presetId, forceMid = true, loc = "zh-CN") => {
      const p = (presets || []).find((x) => x.id === presetId);
      if (!p) return;
      if (p.id !== "custom") {
        root.getElementById("p-lbl").value = p.label || "";
        root.getElementById("p-proto").value = p.protocol || "openai";
        root.getElementById("p-url").value = p.baseUrl || "";
        if (forceMid) root.getElementById("p-mid").value = (p.models && p.models[0]) || "";
      } else {
        root.getElementById("p-lbl").value = "";
        root.getElementById("p-url").value = "";
        if (forceMid) root.getElementById("p-mid").value = "";
      }
      syncModelPicker(root.getElementById("p-m-pick"), p.models || [], root.getElementById("p-mid").value, false, loc);
      root.getElementById("p-key").placeholder = p.optionalKey ? uiT(loc, "provKeyOptionalPh") : uiT(loc, "provKeyPh");
    };
    const fillProviderForm = (root, presets, prov, lastSigRef, loc = "zh-CN") => {
      fillPresetOptions(root.getElementById("p-preset"), presets, lastSigRef, loc);
      const sel = root.getElementById("p-preset");
      if (prov) {
        const match = matchPresetByBase(presets, prov.baseUrl);
        if (sel) sel.value = match ? match.id : "custom";
        const merged = resolveExtModels(prov, presets);
        root.getElementById("p-lbl").value = prov.label || "";
        root.getElementById("p-proto").value = prov.protocol || "openai";
        root.getElementById("p-url").value = prov.baseUrl || "";
        root.getElementById("p-mid").value = prov.modelId || "";
        syncModelPicker(root.getElementById("p-m-pick"), merged, prov.modelId || "", false, loc);
        root.getElementById("p-eff").value = prov.effort || "auto";
        root.getElementById("p-key").value = "";
        root.getElementById("p-key").placeholder = prov.hasKey ? (uiT(loc, "provKeySavedPrefix") + (prov.keyHint || "") + uiT(loc, "provKeySavedSuffix")) : uiT(loc, "provKeyPh");
        root.getElementById("p-del").className = "btn warn";
      } else {
        if (sel && sel.value) applyPresetFields(root, presets, sel.value, true, loc);
        root.getElementById("p-eff").value = "auto";
        root.getElementById("p-key").value = "";
        root.getElementById("p-del").className = "btn warn hidden";
      }
    };
`;
