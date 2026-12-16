# Changelog

## 0.2.1 (2026-12-15)

- 家族样式：36×36 系列图标（蓝青渐变，无底板）、`locale/zh.json` 与 `en.json`（中文标题与描述）、`package.json` 顶层 `icon` 与 `./icon` / `./locale/*.json` 导出。
- README 改为中文为主 + 末尾 English summary；中文名「侧栏插件固定记忆」。
- `tests/package-shape.test.mjs`：守 DSH 列表展示契约（导出、locale 对齐、图标、README 结构）。
- 首发经 GitHub Actions OIDC Trusted Publishing（`publish.yml`，tag `v*` 触发，带 provenance）。

## 0.2.0 (2026-12-15)

- 双策略适配器：策略 A 走公开 `sidebar` 槽位注册表回放（思路致谢 rzcdz/dsh-sidebar-pins-persist），策略 B 经加载器缝在 pins store 创建时水合；共用一个存储键，互为兜底，失效静默降级。
- rzcdz 旧存储键自动迁移。
- `dsh.client.inject` 带入侧栏包，保证槽位注册时可绑定。

## 0.1.0 (2026-12-15)

- 首发（本地验证版，未上 npm）：取消固定的侧栏插件面板跨刷新持久化（加载器缝单策略）。
