# ✦ agy-roundtable-dock

**Turn overlooked, scarce Claude quota into high-leverage design reviews — a zero-dependency multi-model roundtable advisor plugin for Google Antigravity 2.0.**

**[简体中文文档 (README.md) ←](README.md)** · **English**

[![Version: v0.6.1](https://img.shields.io/badge/version-v0.6.1-60a5fa.svg)](CHANGELOG.md)
[![CI](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/ci.yml/badge.svg)](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/ci.yml)
[![CodeQL](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/codeql.yml/badge.svg)](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/codeql.yml)
[![Zero Dependencies](https://img.shields.io/badge/runtime-Zero--Dependency%20Node%20ESM-34d399.svg)](#project-layout)
[![Platform](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/ci.yml)](https://github.com/getep1275564148-ai/agy-roundtable-dock/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-slate.svg)](LICENSE)

> **Why this exists:** In Google Antigravity, Gemini and Claude typically have separate quotas. Gemini is plentiful for everyday coding, reading files, and running commands—while **Claude quota is scarce, so it either burns out quickly on routine turns or sits overlooked and unused.**
>
> `agy-roundtable-dock` summons **fresh, blank-context, thinking-only** native Claude advisors alongside external API models (DeepSeek, Kimi, MiniMax, OpenRouter, Ollama, etc.) inside your active conversation without switching models or copy-pasting context. Run blind-first critiques and randomized anonymous cross-examination to spend minimal Claude quota where diverse reasoning pays off most.

*Naming & compatibility: The GitHub repository is **`agy-roundtable-dock`**, while the internal plugin ID remains `agy-council` to preserve compatibility with existing `plugin_data/agy-council/` directories, rule mirrors, and MCP registration.*

---

## UI Preview (Real Plugin Code · Sanitized Demo Data)

> Rendered directly from this repository's production UI (`buildOverlayRuntimeCode()` and `renderPanelHtml()`) in headless Chromium with synthetic demo state—no personal workspaces, keys, or private transcripts.

| Floating Drawer (Standard) | Floating Drawer (Detailed + Stream) | Side-Pane (SEP-1865 MCP App) |
| :---: | :---: | :---: |
| ![Floating Dock Standard Mode](assets/demo-dock-standard.png) | ![Floating Dock Detailed Mode](assets/demo-dock-detailed.png) | ![SEP-1865 Side-Pane](assets/demo-side-pane.png) |

---

## Measured Data & Engineering Metrics

All figures below come directly from repository checks, automated tests, and local multi-model runs (no synthetic benchmarks):

| Metric | Measured Value | Details |
| :--- | :--- | :--- |
| **External npm dependencies** | **`0`** | Pure Node ESM stdlib; minimal supply-chain surface, fully auditable line by line |
| **Core runtime modules** | **`26` files** | `20` in `src/` + `6` in `sidecars/dock/`, every file strictly **`< 600` lines** (largest: `overlay-script.mjs` at 578 lines) |
| **Automated tests** | **`1,547` lines core + `10/10` DSH** | Covers file locks, secret isolation, CDP filtering, verdict gate, SSE aggregation, VM click tests, prompt hard locks, and `url-guard` |
| **CI & security scanning** | **`4`-matrix + CodeQL** | `ubuntu` (Node 20/22), `windows` (Node 22), `macos` (Node 22) + GitHub native CodeQL (`security-extended`) |
| **External API ecosystem** | **`16` built-in presets + JSON plugins** | Includes DeepSeek, Kimi (`kimi-k3.1-pro`), MiniMax, OpenCode, OpenRouter, Ollama, and custom providers |
| **Quota guardrails** | **`1800 / 3000`-char lock + `<= 500`-char cap** | Plus 24h native Claude model cache, sleeping idle state (0 usage), and fresh-advisor reset hints |
| **Real 2-round anonymous debate** | **3 seats caught real defect** | In a live `Opus 5.5 + DeepSeek + kimi` run with shuffled anonymous labels (`Seat A/B/C`) in Round 2, seats caught a nested regex bypass (`[AGY-[AGY-]...]`) and reversed their Round 1 stance from silent stripping to save-time hard rejection |
| **4-seat latency/cost observation** | **Flexible seat selection** | Empirically, `kimi` added modest delta while `minimax` reasoning calls took **23–59s** (up to **~6,730 tokens**, hitting 60s timeout once)—motivating SSE stream aggregation (`src/sse-aggregate.mjs`) and leaving seat count 100% up to the user |
| **UI stability** | **0px reflow + pinned anchor** | Single-row header with zero vertical jump on `中 ↔ EN`; floating pill pins cleanly **8px left of the composer's mode button (`Turbo`/`极速`)** via `position: fixed` with zero footer DOM mutation |

---

## Detailed Features

### 1. Dual-Entry Visual UI
- **Floating Pill Left of `Turbo` / `极速` (Recommended)**: Over loopback CDP, pins a compact `✦ Roundtable · Auto` pill **8px left of the composer's bottom-right mode button** (vertically centered, zero DOM injection into the footer) and opens a **draggable, position-persistent** drawer.
- **Native Side-Pane (SEP-1865 MCP App)**: Always synchronized with the floating drawer on one shared state store.
- **3 Densities & 0-Token Bilingual UI**: Switch **Lite / Std / Full** densities and toggle **`EN / 中`** with zero height jump.
- **Split-Pill Seat Controls**: Click the left half of a model chip to toggle participation; click the right half to expand reasoning effort (`Low / Medium / High`) or an inline external model/effort quick-switcher tray.
- **Top-Right `⚙` Settings Drawer**: Shared gear toggle in both floating Dock and side-pane, supporting layered `Escape` dismissal and `Tab` focus trapping.

### 2. Four Differentiated Task Modes (2×2 Hover-Popup Grid)
Native `<select>` menus cannot render rich hover descriptions, so the 4 built-in presets render as a **2×2 pill grid** with scenario hints and **custom hover popups** (no redundant `(Default)` suffix or duplicate OS white `title` tooltips). Users freely pick any seat count—`Rec X–Y seats` sits right next to **Seats** as a reference hint only:

| Mode | When to Use | Default Policy | Output Structure |
| :--- | :--- | :--- | :--- |
| **Blind Decision (Pick Option)** | Architecture choices, trade-offs | Anonymous On / Roles Off / Auto Debate | Verdict · Confidence (0–100) · Assumptions (≤3) · Strongest Counterexample · Rollback criteria |
| **Red Team (Risk Audit)** | Pre-launch review, security audit | Anonymous On / Auto Pool / Force 1R | Vulnerability/Path · Trigger · Severity · Minimal Fix (no praise) |
| **Fact Check (Docs & Bugs)** | API compatibility, hard bugs | Anonymous On / Roles Off / Auto Debate | Claim · Evidence · Counterexample · Unknowns (no guessing) |
| **Parallel Lenses (Architecture)** | Open research, complex design | Anonymous On / Auto Pool / Auto Debate | Top 3 insights per lens · Cross-lens conflicts (with 1 cross-lens fatal alert clause) |

### 3. Five Auto-Saved Debate Switches + Always-Visible Risk Tooltips
All switches auto-save. Diverging from a preset auto-switches to **Custom** and remembers `lastCustomSnapshot`. Every switch shows a persistent **`i` icon** (neutral when safe, amber when risky) whose hover tooltip states **only the consequence** of turning that switch off/on:

| Switch | Options | Always-Visible Risk Tooltip |
| :--- | :--- | :--- |
| **Anonymous Debate** | On / Off | Turning off anonymous debate may cause models to conform to stronger seats |
| **Role Division** | Off / Auto Pool / Custom (1–8) | Turning off role division may cause overlapping points across seats (overflow seats become cross-lens integrators) |
| **Cross-Exam Round** | Auto / Force 1R / Off | Off skips cross-critique; Force 1R uses 1 extra round of time & quota |
| **Targeted Follow-Up** | Off / On | Turning on follow-up may cause divergence and extra token usage |
| **Coordinator Joins** | Off / Join | When on, anonymous to other seats only; coordinator sees origins |

### 4. Single-Textarea Prompt Editor (Manual Save + Defense-in-Depth Hard Locks)
- **Minimal UX**: One plain `<textarea>` for task instructions (no cluttered split slots or read-only lock boxes). Manual **Save Prompt**, **Discard**, **Reset Default**, and **Reset All** (backups written to `prompt-profiles.prev.json`).
- **Hard-Lock Safety**:
  - Save-time **hard rejection** for control chars, `{{}}` template interpolation, `[AGY-...]` / `[HARD-LOCK-END]` / `<system>` / forged verdict markers, and prompt-override injection phrases;
  - Runtime wraps every advisor call in immutable `HARD_LOCK_HEADER` / `HARD_LOCK_FOOTER` constants plus a fixed-point fallback sanitizer;
  - Corrupt JSON files are preserved to `prompt-profiles.corrupt.json` and safely reset to factory presets.

### 5. Global Modes, Quota Guardrails & Extensible Providers
- **`off` / `guided` / `auto`** global switches (0-token instant toggle) + **Auto Multi-Round (up to 6)** or **Step Manual** cadence with mid-stream user interjection.
- **Debiasing & Guardrails**: 4-section `blind_first` validator, structured `verdict-gate.mjs` (fail-closed, never deduplicates blockers or cross-seat items), one-click `max_tokens: 64` SSE `provider-probe.mjs`, opt-in `[Blocker]`-only `blocker-crosscheck.mjs`, and `src/sse-aggregate.mjs` stream aggregation (keeps long reasoning connections alive to prevent 524 timeouts with automatic HTTP 400 fallback).
- **16 Built-in Providers + JSON Plugins + Debounced `/models` Auto-Fetch** (replaces stale default models automatically when pasting an API key).
- **Experimental DSH Adapter (`adapters/dsh/`, DSH version under active development)**: Standalone MCP entry, sensitive-file deny list, dynamic backtick `fenceFor`, revision-bound approval protocol, and local panel server (`npm run test:dsh`, `10/10` passing, isolated data directory).

### 6. Security & Cross-Process Reliability
- **Isolated `secrets.json`**: Keys never enter `state.json`, UI snapshots, or prompts (last-4 mask `••••abcd` only; `0600` on POSIX, user profile ACL on Windows; see [SECURITY.md](SECURITY.md)).
- **Hardened Loopback CDP**: `sidecars/dock/cdp-client.mjs` validates `/json/version` (`1 MB` cap) and restricts `target.url` strictly to `vscode-webview:`, `vscode-file:`, and loopback HTTP/HTTPS (removed `file:`, `app:`, `electron:`).
- **URL Guard (`src/url-guard.mjs`)**: Non-loopback HTTPS enforcement, exact loopback host check (blocks `localhost.evil.com`), rejects `userinfo`, and strips `Authorization` on cross-origin redirects.
- **Shared Atomic File Locks**: `src/file-lock.mjs` protects `state.json`, `secrets.json`, `provider-plugins.json`, and `prompt-profiles.json` with `mkdir` locking and Windows `EPERM/EBUSY/EACCES` backoff retries.

---

## Quick Install

Zero external dependencies. Core MCP and tests require **Node `>= 20`** (the Dock sidecar uses built-in `globalThis.WebSocket`, preferring system Node `>= 22` or Antigravity's bundled `v24` runtime).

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

Open via: (1) **`✦`** pill left of the composer's mode button, (2) Left sidebar (`Ctrl+B`), (3) Right auxiliary pane (`+`), or (4) `/council` (`off | guided | auto | model <name> | reset`).

---

## Project Layout

```text
agy-roundtable-dock/
├── plugin.json                # Antigravity plugin manifest
├── mcp_config.json            # MCP stdio launcher config
├── rules/AGENTS.md            # Lightweight always-on routing rule
├── skills/council/SKILL.md    # Debiased roundtable protocol
├── src/                       # 20 core modules (all < 600 lines)
│   ├── prompt-profiles.mjs    # 4 presets, 5 switches, hard locks & validator
│   ├── panel-profiles-ui.mjs  # Side-pane settings card & single-textarea editor
│   ├── sse-aggregate.mjs      # Zero-dependency SSE stream aggregator
│   ├── url-guard.mjs          # HTTPS / exact loopback / redirect auth guard
│   ├── verdict-gate.mjs       # Fail-closed verdict gate & approval validator
│   ├── blocker-crosscheck.mjs # Opt-in >=3-seat [Blocker]-only cross-check
│   ├── provider-probe.mjs     # Lightweight SSE reasoning compatibility probe
│   └── ...                    # FSM, locks, secret store, presets, client & i18n
├── sidecars/dock/             # 6 floating Dock modules (all < 600 lines)
├── adapters/dsh/              # Experimental DeepSeek Harness adapter (10/10 tests)
├── scripts/install.mjs        # Cross-platform installer & smoke check
└── test/run-tests.mjs         # 1,547-line zero-dependency core test suite
```

Run tests:
```sh
npm test          # Core suite (hygiene, locks, redaction, CDP, VM UI & MCP)
npm run test:dsh  # DSH adapter suite (10/10 tests)
```

Docs: [Security & Threat Model (SECURITY.md)](SECURITY.md) · [Changelog (CHANGELOG.md)](CHANGELOG.md) · [Contributing (CONTRIBUTING.md)](CONTRIBUTING.md)

---

## Acknowledgments & License

Inspired by open ideas from [karpathy/llm-council](https://github.com/karpathy/llm-council), [kdvlr/agy-council](https://github.com/kdvlr/agy-council), [QUDAD-ENT/agy-roundtable](https://github.com/QUDAD-ENT/agy-roundtable), [zzhiwen168/antigravity-pal-council](https://github.com/zzhiwen168/antigravity-pal-council), and [ryan-kel/agy-advisor](https://github.com/ryan-kel/agy-advisor). `agy-roundtable-dock` focuses on zero-dependency installation, floating dock ergonomics, and careful native Claude quota stewardship.

Released under the [MIT License](LICENSE).
