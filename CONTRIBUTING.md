# Contributing / 贡献指南

感谢关注 `agy-roundtable-dock`！本项目坚持**零第三方依赖、小模块可审计、跨平台可回归测试**的工程原则。

## 开发约束

1. **零第三方依赖**：禁止引入需要 `npm install` 的运行时依赖；仅使用 Node.js 内置模块与浏览器标准 API。
2. **单文件行数门禁**：`src/`、`dist/`、`scripts/`、`sidecars/dock/` 下每个文件须保持 `< 600` 行（由 `npm test` 自动校验）。
3. **文件编码与换行**：
   - `.mjs` / `.json` / `.md` / `.sh` / `.svg` 使用 **UTF-8 无 BOM**（其中 `.sh` 强制 LF）。
   - `.ps1` 使用 **UTF-8 带 BOM**（兼容 Windows PowerShell 5.1）。
4. **单点真相**：
   - 安装逻辑仅写在 `scripts/install.mjs`；`install.ps1` 与 `install.sh` 仅做运行时查找与参数透传。
   - `dist/mcp-server.mjs` 仅作为指向 `../src/mcp-server.mjs` 的薄入口，勿在其中重复业务逻辑。
5. **隐私与安全**：禁止提交任何 API Key、真实 `state.json`/`secrets.json` 或本机绝对路径/私有端口；安全问题请先参阅 [SECURITY.md](SECURITY.md)。

## 本地运行测试与安装

```sh
npm test
# 或
node test/run-tests.mjs
```

本地安装与状态检查：

```sh
npm run plugin:install
npm run plugin:doctor
npm run plugin:status
```

## 提交 PR 前检查清单

- [ ] `npm test` 全量通过（无 `TEST_*` 环境变量分支污染生产代码）。
- [ ] 新增或修改的协议/接口行为已同步补齐回归测试。
- [ ] 如涉及用户可见文案或行为变更，已同步更新 `README.md` / `README_EN.md` 与 `CHANGELOG.md`。
- [ ] 确认 Git 暂存区无密钥、日志或本地缓存文件。
