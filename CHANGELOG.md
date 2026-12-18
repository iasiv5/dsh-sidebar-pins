# Changelog

## 0.2.3 (2026-12-18)

- DSH `0.3.0-rc.4` 实测收录：宿主侧为 RE-PUBLISH（sba audit-candidate 退出码 0——8 锚点包仅 manifest/docs 差异，runtime `lib/` 零 diff），本插件 client bundle 与 rc.3 逐字节同态、无上游漂移面；`check-seams.sh` 五条全绿（bundle 走 facade、上游未原生持久化、`immediately` 机制在位、pins store 形状未变、`next` dist-tag=rc.4=装机版），生产宿主升级后在役正常（journal 无本插件激活错误）。徽章按单最新版形态升 `0.3.0-rc.4`；运行时代码无改动。
- 仅 Web 实测；Desktop 仍未验证。

## 0.2.2 (2026-12-16)

- DSH `0.3.0-rc.3` 实测收录：`check-seams.sh` 五条全绿（侧栏 bundle 仍走 facade、上游未原生持久化、`immediately` 机制在位、pins store 形状未变、`next` dist-tag 对齐），隔离 Web 宿主（049 runbook）上四项行为验证全过——facade 标记在位、取消固定写入 `["schedules"]`、刷新后仍隐藏、清除存储后恢复。徽章与 README 实测句同步为 `0.3.0-rc.2 | 0.3.0-rc.3`；运行时代码无改动。
- 仅 Web 实测；Desktop 仍未验证。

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
