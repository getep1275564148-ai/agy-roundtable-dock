# ✦ agy-roundtable-dock

**A zero-dependency multi-model roundtable advisor plugin for Google Antigravity 2.0 — with a floating composer dock & native side-pane UI.**

**[简体中文文档 (README.md) ←](README.md)** · **English**

[![Version: v0.5.0](https://img.shields.io/badge/version-v0.5.0-60a5fa.svg)](CHANGELOG.md)
[![CI](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/ci.yml/badge.svg)](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/ci.yml)
[![Zero Dependencies](https://img.shields.io/badge/runtime-Zero--Dependency%20Node%20ESM-34d399.svg)](#project-layout)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-94a3b8.svg)](#quick-install)
[![License: MIT](https://img.shields.io/badge/license-MIT-slate.svg)](LICENSE)

> Bring in **fresh, zero-tool, blank-context** native Claude advisors alongside external API models (DeepSeek, Kimi, OpenRouter, Ollama, etc.) directly inside your active Antigravity conversation—run blind-first design critiques and multi-model convergence without switching models or copy-pasting context.

*Note: The GitHub repository is named **`agy-roundtable-dock`**, while the internal plugin ID remains `agy-council` for backward compatibility with existing `plugin_data/agy-council/` state and rules mirrors.*

---

## UI Preview (Real Plugin Code · Sanitized Demo Data)

> Rendered directly from this repository's real production UI (`buildOverlayRuntimeCode()` and `renderPanelHtml()`) in headless Chromium using synthetic demo state — no personal workspaces, keys, or private transcripts.

| Composer Dock + Drawer (Standard) | Floating Drawer (Detailed + Stream) | Side-Pane (SEP-1865 MCP App) |
| :---: | :---: | :---: |
| ![Floating Dock Standard Mode](assets/demo-dock-standard.png) | ![Floating Dock Detailed Mode](assets/demo-dock-detailed.png) | ![SEP-1865 Side-Pane](assets/demo-side-pane.png) |

---

## Highlights & Features

### 1. Dual-Entry Visual UI (Floating Composer Dock + Side-Pane)
- **Composer Footer Dock (Recommended)**: Injects a lightweight `✦ Roundtable · Auto` pill into the active composer footer over loopback CDP, opening a **draggable, position-persistent, smooth-accordion** floating drawer with **Compact / Standard / Detailed** density modes.
- **Native Side-Pane & Global Entry**: Implements the SEP-1865 MCP App specification so the auxiliary pane and floating drawer share one synchronized state in real time.
- **Split-Pill Seat Controls**: Click the left half of any model chip to toggle participation; click the right half to smoothly expand effort levels (`Low / Medium / High`) or an inline external model quick-switcher tray (including post-add `Default / Low / Med / High` reasoning effort controls for external seats).
- **Bilingual UI (`zh-CN` / `en-US`) & A11y**: Click **`EN / 中`** in the dock header (`#d-lang`) or side-pane header (`#lang-toggle-btn`) for 0-token synced language switching persisted to `uiLocale`. Includes `:focus-visible` rings, ARIA semantics, layered `Escape` dismissal, and drawer `Tab / Shift+Tab` focus trapping.

### 2. Three Global Modes & Dual Cadence (0-Token Switching)
- **`off`**: Fully silent, zero Claude/external calls, zero latency overhead on normal turns.
- **`guided` (default)**: Surfaces a concise brief before high-leverage steps (new designs, architecture choices, multi-file plans, hard debugging) and waits for confirmation.
- **`auto`**: Automatically convenes selected seats and converges in parallel.
- **Cadence**: Switch between **Auto Multi-Round** (up to 6 rounds until consensus) and **Step-by-Step Manual** (pause between rounds, interject constraints, or finish on demand).

### 3. Debiased Framing & Quota Guardrails
- **4-Section `blind_first` Template**: Validates `[目标]` (Goal), `[硬约束]` (Constraints), `[实测事实]` (Verified Facts), and `[待解问题]` (Open Questions) to keep the coordinator's preset opinion out of round 1.
- **`red_team` Mode**: Clearly separates verified facts from hypotheses when reviewing existing proposals or bugs.
- **Protocol-Level Thinking-Only Framing & `[NEED_INFO]` Requests**: `SKILL.md` and built-in advisor prompts instruct seats to reason without scanning repos or running commands, asking for targeted missing facts instead. *Note: this is currently a prompt/protocol convention rather than an OS/runtime tool sandbox.*
- **Token-Saving Controls**:
  - One-click `1800 / 3000`-character brief lock toggle;
  - Non-destructive reset-advisor hints on topic switches or long threads (dismissible);
  - 24-hour native Claude model cache to cut pre-flight round-trips;
  - **Structured Verdict Gate (`src/verdict-gate.mjs`)**: Strips code fences before checking strict final-line `[VERDICT: PASS]` / `[CONSENSUS]` / `[NEED_USER_DECISION]` / `[NEED_INFO]`, short-circuits only from round 2+ with zero open `[Blocker]` items (fail-closed to `REVISE`), never deduplicates blockers or cross-seat findings, and folds duplicate `[Concern]` items only within the same seat.
  - **One-Click Reasoning Probe (`src/provider-probe.mjs`)**: Click **探针 (Probe)** in the provider form to run a `max_tokens: 64` SSE probe with `stream_options.include_usage` and up to 3 HTTP-400 fallbacks (stripping `stream_options`, then `reasoning_effort`), reporting `TTFT`, `TTFC`, SSE support, reasoning field, `reasoning_tokens`, and `effort` rejection status (`not_rejected` / `rejected`).
  - **Revision-Bound Approval Helper (`validateApprovalNote`)**: Validates `{ agreed: true, rev, checked }`, disabled on round 1 and whenever open blockers remain.
  - Built-in `<= 500`-char conciseness constraint for external API advisors, automatically omitting incompatible `temperature` parameters for reasoning models (`o1/o3/o4`, `deepseek-r1`/`flash`, `reasoner`/`thinking`, `kimi-k2.5`/`k3*`, `minimax-m*`, `glm-z1`, `qwq`) with targeted HTTP 400 fallback retries.
  - **Optional `[Blocker]`-Only Cross-Check (`src/blocker-crosscheck.mjs`)**: Opt-in (`blockerCrossCheck: false` by default). For `>= 3` seats, strips code fences, extracts only line-start `[Blocker]` items, and anonymizes seats as `Seat-A/B/C` without multiplying native quota via full shuffled peer review.

### 4. Extensible External API Provider Ecosystem
- **16 Built-in Presets**: DeepSeek, Kimi / Moonshot (incl. `kimi-k3.1-pro`), MiniMax (domestic `api.minimaxi.com/v1` default), OpenCode, OpenRouter, SiliconFlow, Zhipu GLM, DashScope (Qwen), Volcengine (Doubao), xAI Grok, Groq, Ollama (local), OpenAI, Anthropic, Google Gemini, and Custom.
- **JSON Provider Plugin Import**: Extend presets with single objects, arrays, or `{ providers: [...] }` manifests.
- **Auto `/models` Fetch & Persistence**: Debounced auto-fetch on API key entry replaces stale defaults instead of mixing them in, syncing directly into the dropdown and post-add quick-switch tray (with reasoning effort toggles).
- **Anti-Spoofing Native Check**: Matches only real available Claude models on the account and fails loudly instead of silently substituting another model.

### 5. Local Security & Dual-Process Consistency
- **Isolated Credential Store**: API keys live exclusively in `<dataDir>/secrets.json` (no plaintext `.bak` duplicate), never inside `state.json`, UI snapshots, or prompts (last-4 mask `••••abcd` only; password inputs clear after save). File mode `0600` is applied on macOS/Linux; on **Windows**, `fs.chmod` is near no-op and protection relies on the user profile directory ACL (see [SECURITY.md](SECURITY.md) for the full threat model).
- **Hardened HTTP Client**: Uses `x-goog-api-key` headers for Gemini model discovery, enforces a `2 MB` streaming body cap, truncates + redacts `Bearer` / `sk-` / `AIza` / `?key=` tokens from error messages, and retries once without `reasoning_effort` when an OpenAI-compatible gateway rejects that parameter with HTTP 400.
- **Cross-Process Write Safety**: `state.json`, `secrets.json`, and `provider-plugins.json` share a single atomic `mkdir` file lock + lock-inside read-modify-write transaction + monotonic `rev` counter + Windows `EPERM/EBUSY/EACCES` backoff retries (`.bak` read fallback applies to `state.json` only).
- **Renderer Safety**: Loopback-only CDP targeting (`127.0.0.1 / localhost / ::1`) plus a `target.url` allowlist (Antigravity/Electron schemes or loopback HTTP), HTML escaping on dynamic strings, and `event.source` verification for MCP App messages.
- **Single-Source-of-Truth Layout**: `dist/mcp-server.mjs` is a 14-line thin launcher re-exporting `../src/mcp-server.mjs` (no build drift); `install.ps1` and `install.sh` only locate Node / Antigravity and delegate all work to `scripts/install.mjs`.

---

## Protocol Example (Redacted Excerpt)

A concise `blind_first` brief (omitting the coordinator's preset preference) and an external reasoning advisor reply:

```text
[目标] Design a minimal concurrent-write guard for shared state.json
[硬约束] Zero dependencies; Windows / macOS / Linux; <600 lines per source file
[实测事实] MCP server and Dock sidecar concurrently run setConfig / appendRound
[待解问题] How should stale lock takeover avoid removing a live lock? Do we need monotonic rev?
```

```text
### [DeepSeek (deepseek-flash)]
1. [Blocker] Do not break locks on TTL > 10s alone; verify owner PID liveness (ESRCH) before rename-away.
2. [Concern] Windows rename can throw EPERM/EBUSY; add backoff retries and .bak fallback.
3. [Suggestion] Re-read under lock + monotonic rev CAS (up to 3 replays) to prevent lost updates.
[CONSENSUS]
```

> Note: See the sanitized UI preview images above rendered from real plugin code; interactive GIF walkthroughs are welcome via PR.

---

## Compatibility & Current Limitations

| Area | Status |
| :--- | :--- |
| **Node.js Version** | Installers prefer system **Node `>= 22`** (for `globalThis.WebSocket` in the Dock sidecar); if only Node 18–21 is installed, Antigravity's bundled runtime (`v24`) is preferred. Core MCP & tests remain compatible with Node `>= 18`. |
| **DOM Injection Fallback** | The sidecar retries every `1.5s` and logs diagnostics to `<dataDir>/dock-diag.log`. If a host UI update breaks the composer pill selector, the native SEP-1865 side-pane & sidebar entries remain fully usable. |
| **UI Language (i18n)** | Both docs and plugin UI (floating dock + side-pane) support **Simplified Chinese / English** via the header **`EN / 中`** toggle (0-token, synced & persisted); built-in prompt templates remain primarily Simplified Chinese. |
| **Accessibility (a11y)** | Supports drag/position persistence, `:focus-visible` rings, ARIA labels/states, layered `Escape` dismissal, drawer `Tab / Shift+Tab` focus trap, and focus restoration on close. |

---

## Quick Install

Zero external packages required. Core MCP runs on Node `>= 18` (Dock sidecar uses built-in `globalThis.WebSocket`, requiring Node `>= 22`). When system Node is missing, installers fall back to Antigravity's bundled runtime (`ELECTRON_RUN_AS_NODE=1`).

**Windows (PowerShell):**
```powershell
git clone https://github.com/getep1275564148-ai/agy-roundtable-dock.git
cd agy-roundtable-dock
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

**macOS / Linux:**
```sh
git clone https://github.com/getep1275564148-ai/agy-roundtable-dock.git
cd agy-roundtable-dock
sh ./install.sh
```

Open **圆桌顾问 (Roundtable Advisor)** via:
1. The **`✦`** capsule pill inside the composer footer (recommended);
2. Left global sidebar (`Ctrl+B`);
3. Right auxiliary pane (`+` menu);
4. Chat command `/council`.

### Slash Commands
- `/council` — Open panel or convene a roundtable
- `/council off` / `guided` / `auto` — Switch global mode instantly (0 tokens)
- `/council model <name>` — Select and persist the default native Claude model
- `/council reset` — Retire the sleeping advisor so the next run starts completely fresh

---

## Project Layout

```text
agy-roundtable-dock/
├── plugin.json                # Antigravity plugin manifest
├── mcp_config.json            # MCP stdio launcher config
├── rules/AGENTS.md            # Lightweight always-on routing rule with mirrored state
├── skills/council/SKILL.md    # 7-step debiased roundtable protocol
├── src/                       # Core FSM, lock/CAS I/O, secret store, presets, HTTP client, MCP & side-pane UI
├── sidecars/dock/             # Loopback CDP sidecar, Shadow DOM overlay & drag/accordion UI
├── scripts/install.mjs        # Cross-platform installer & smoke check
└── test/run-tests.mjs         # Zero-dependency unit, mock HTTP, VM UI & MCP framing suite
```

Run the test suite:
```sh
npm test
# or
node test/run-tests.mjs
```

Docs: [Security & Threat Model (SECURITY.md)](SECURITY.md) · [Changelog (CHANGELOG.md)](CHANGELOG.md) · [Contributing (CONTRIBUTING.md)](CONTRIBUTING.md)

---

## Future Directions
- Quick toggle for MiniMax international endpoint (`api.minimax.io/v1`), additional live reasoning-probe samples, and optional English built-in prompt templates.

---

## Acknowledgments & License

Inspired by open ideas from the multi-model collaboration community, including [karpathy/llm-council](https://github.com/karpathy/llm-council), [kdvlr/agy-council](https://github.com/kdvlr/agy-council), [QUDAD-ENT/agy-roundtable](https://github.com/QUDAD-ENT/agy-roundtable), [zzhiwen168/antigravity-pal-council](https://github.com/zzhiwen168/antigravity-pal-council), and [ryan-kel/agy-advisor](https://github.com/ryan-kel/agy-advisor). Each project takes a different architectural angle; `agy-roundtable-dock` focuses on zero-dependency installation, floating dock ergonomics, and careful native quota stewardship.

Released under the [MIT License](LICENSE).
