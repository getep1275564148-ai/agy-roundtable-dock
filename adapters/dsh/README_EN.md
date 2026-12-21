# agy-roundtable-dock — DeepSeek Harness (DSH) Adapter Package

Zero-dependency MCP stdio adapter layer for **DeepSeek Harness (DSH 0.2.x)**. Reuses the `agy-roundtable-dock` multi-model roundtable core without any IDE floating dock or CDP sidecar.

## Quick Setup (Recommended: Cordis Patch)
1. Ensure Node.js 18+ is installed (zero third-party dependencies, no `npm install` needed).
2. Automatically append the `@deepseek-ai/dsh-mcp-client` row into your DSH profile's `cordis.patch.yml` (creates a timestamped backup first):
   ```bash
   node adapters/dsh/install-dsh.mjs install --profile web
   ```
   > Use `--profile desktop` or `--profile global` if needed, or run `node adapters/dsh/install-dsh.mjs print` to preview the exact YAML snippet first.
3. Start a DSH session in **Standard** or **Code** mode (Minimal mode hides MCP tools). Tools register as `mcp__agy-council__*`.
4. Load `adapters/dsh/SKILL.md` and configure external API seats (`ext:*`) via `mcp__agy-council__app_manage_provider`.

## Data Directory Priority & Dual-Host Isolation
1. `--data-dir <path>` (highest priority)
2. `ROUNDTABLE_DATA_DIR` environment variable
3. Default fallback: `~/.dsh/plugin-data/agy-roundtable`

DSH and Antigravity keep strictly isolated data directories and `secrets.json` files by default.

## Security Boundaries
- `context-builder.mjs` blocks sensitive paths (`.env*`, `*.pem`, `*.key`, `*secrets*`, `*credential*`, `id_rsa*`, `*.pfx`, `*.p12`, `.npmrc`, `.netrc`, `*.sqlite*`, etc.), redacts inline secrets, and wraps snippets with dynamic backtick fences (`fenceFor`).
- `dsh-mcp-entry.mjs` rejects `selectedModel`, `sync_models`, and `native:`-only seat configurations so DSH runs purely on external API seats (`ext:*`).

## Run Regression Tests
```bash
npm run test:dsh
```
