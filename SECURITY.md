# Security Policy / 安全策略与威胁模型

## 报告漏洞 / Reporting a Vulnerability

请勿在公开 Issue 中粘贴 API Key、令牌、`secrets.json` 或包含本机隐私路径的日志。

如发现安全漏洞（例如密钥泄漏、CDP 越权、XSS 或 JSON 导入校验绕过），请通过 GitHub **Security Advisories** 私密提交，或在脱敏复现信息后联系维护者。

Please do **not** post API keys, tokens, `secrets.json`, or unredacted local paths in public issues. Use GitHub **Security Advisories** for private vulnerability reports.

---

## 威胁模型（Threat Model）

### 本插件保护的边界（In Scope）

1. **API Key 与会话状态隔离**
   - 外部 API Key 仅存储在 `<dataDir>/secrets.json`（不保留明文 `.bak` 副本），绝不写入 `state.json`、UI 快照、MCP 返回值或模型上下文（前端仅显示末 4 位掩码 `••••abcd`，保存成功后清空输入框）。
   - **跨平台权限说明（重要）**：在 macOS / Linux 上会设置文件权限 `0600`；在 **Windows** 上 Node 的 `fs.chmod` 近似 no-op，实际文件保护依赖当前操作系统用户目录 ACL（`%USERPROFILE%\.gemini\antigravity\plugin_data\agy-council\`）。
   - **历史数据保留与清除**：`state.json` 本地最多保留最近 12 个会话（每会话最多 60 条轮次记录，每外部供应商最多保留 24 条对话上下文）。执行 `/council reset` 清空当前会话历史；删除 `<dataDir>/state.json` 可清空全部本地记录。
2. **HTTP 请求与响应防护**
   - Gemini 模型拉取使用 `x-goog-api-key` 请求头而非 URL query 参数，降低密钥落入代理/访问日志的风险。
   - 外部响应体流式读取上限为 **2 MB**，防止异常超大响应导致内存耗尽。
   - 错误信息在返回前先截断长度，再通过正则脱敏 `Bearer`、`sk-`、`AIza`、`?key=` 及当前调用密钥明文。
   - `Base URL` 仅允许 `http://` 或 `https://`；`src/url-guard.mjs` 提供非回环强制 HTTPS、精确回环匹配（防 `localhost.evil.com`）、禁 `userinfo` 凭据及跨源重定向剥离 `Authorization` 守卫。
3. **本地回环 CDP 注入边界**
   - 悬浮 Dock sidecar（`sidecars/dock/cdp-client.mjs`）仅读取本机 `DevToolsActivePort`，先校验 `/json/version` 浏览器标识（`Chrome/Chromium/Electron/Antigravity`）与 1 MB 响应上限，再强制校验 `ws:` 协议、端口匹配、回环主机名（`127.0.0.1` / `localhost` / `::1`）、路径 `/devtools/page/<targetId>`、无 URL 凭据，且 `target.url` 仅允许 `vscode-webview:`、`vscode-file:` 或回环 HTTP/HTTPS（已移除 `file:`、`app:`、`electron:`）。
   - 注入界面隔离在 Shadow DOM 内；动态内容统一经 HTML 转义；SEP-1865 MCP App `postMessage` 校验 `event.source === window.parent`。
4. **协议级约束与提示词硬锁边界说明**
   - “零工具纯思考”与 `[CONSENSUS]` / `[NEED_USER_DECISION]` 终结目前主要依赖 `SKILL.md`、内置提示词首尾双锁常量（`src/prompt-profiles.mjs`）及已落地的结构化判定门卫（`src/verdict-gate.mjs`），并非独立运行时权限沙箱。
   - 用户自定义提示词仅存纯数据文件 `<dataDir>/prompt-profiles.json`（不触碰 `secrets.json`），保存时硬拒绝控制符、`{{}}` 二次插值与伪造系统/判定标记，运行时仍保留不动点剥离兜底。
5. **供应商 JSON 插件导入**
   - 仅接受纯数据 JSON（对象、数组或 `{ providers: [...] }`），经过字段清洗与 `http(s)` URL 校验，最多保留 60 条，**不执行任何插件代码**。
6. **跨进程文件锁与损坏兜底**
   - `state.json`、`secrets.json`、`provider-plugins.json` 与 `prompt-profiles.json` 共用 `src/file-lock.mjs` 的原子 `mkdir` 锁目录 + 锁内重读-修改-写事务 + Windows `EPERM/EBUSY/EACCES` 重试（`state.json` 留 `.bak` 兜底，`prompt-profiles.json` 重置/损坏保留 `.prev.json`/`.corrupt.json`）。
7. **零第三方依赖与 CI 安全扫描**
   - 无传递 npm 依赖（`engines.node >= 20`），CI 覆盖 Ubuntu / Windows / macOS 并包含 `node --check` 与 GitHub 原生 CodeQL 扫描，全部源码可逐文件审计。

### 明确不在保护范围内（Out of Scope）

- **同用户本地恶意进程**：如果攻击者已获得当前操作系统用户权限，可直接读取用户目录下的所有明文文件（含 `secrets.json` 与宿主配置）。
- **用户主动配置的第三方中转端点**：向自定义 `http://` 或不可信 `https://` API 端点发送的请求正文与密钥，其安全性由对应端点负责；非本机地址建议使用 `https://`。
- **宿主本身 DOM / 协议升级或受损**：若 Antigravity 宿主被篡改或存在自身漏洞，插件无法提供额外隔离。
- **未脱敏的外部对话内容**：虽然默认启用了简报长度锁与零工具纯思考约束，但发往外部 API 席位的简报内容仍会离开本机，请勿在简报中粘贴真实密钥或敏感凭据。

---

## 本地安全自检 / Quick Audit Checklist

- 执行 `npm test`：验证 `secrets.json` / `state.json` 隔离、CDP 回环过滤、错误脱敏与静态编码门禁。
- 提交任何 PR 前确认未跟踪 `state.json*`、`secrets.json*`、`provider-plugins.json`、`*.log`、`*.bak`。
