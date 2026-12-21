# agy-roundtable-dock — DeepSeek Harness (DSH) 适配包

面向 **DeepSeek Harness (DSH 0.2.x)** 的零依赖 MCP stdio 适配层，复用 `agy-roundtable-dock` 核心多模型圆桌引擎，彻底解耦 IDE 浮窗与 CDP 侧车。

## 快速接入（推荐：Cordis Patch）
1. 确认本机已安装 Node.js 20+（零第三方依赖，无需 `npm install`）。
2. 自动写入 DSH Web Profile 的 `cordis.patch.yml`（会先自动备份原文件）：
   ```bash
   node adapters/dsh/install-dsh.mjs install --profile web
   ```
   > 如需用于桌面端或全局生效，可将 `--profile web` 替换为 `--profile desktop` 或 `--profile global`；若只想先预览 YAML 内容，运行 `node adapters/dsh/install-dsh.mjs print`。
3. 确认 DSH 会话处于 **Standard** 或 **Code** 模式（Minimal 模式会隐藏 MCP 工具），工具将自动注册为 `mcp__agy-council__*`。
4. 在 DSH 中引用 `adapters/dsh/SKILL.md`，并通过 `mcp__agy-council__app_manage_provider` 配置外部 API 席位（`ext:*`）。

## 数据目录优先级与双宿主隔离
1. `--data-dir <path>`（命令行最高优先级）
2. 环境变量 `ROUNDTABLE_DATA_DIR`
3. 默认路径：`~/.dsh/plugin-data/agy-roundtable`

默认情况下 DSH 与 Antigravity 各自读写独立数据目录与 `secrets.json`，互不越权。

## 安全边界
- `context-builder.mjs` 默认拦截 `.env*`、`*.pem`、`*.key`、`*secrets*`、`*credential*`、`id_rsa*`、`*.pfx`、`*.p12`、`.npmrc`、`.netrc`、`*.sqlite*` 等敏感路径，并对代码片段执行行内密钥脱敏与动态反引号围栏（`fenceFor`）。
- `dsh-mcp-entry.mjs` 拒绝 `selectedModel`、`sync_models` 与纯 `native:` 席位，强制运行在外部 API 席位（`ext:*`）模式。

## 运行回归测试
```bash
npm run test:dsh
```
