# 侧栏插件固定记忆（dsh-sidebar-pins）

[![npm](https://img.shields.io/npm/v/@iasiv5/dsh-sidebar-pins?label=npm)](https://www.npmjs.com/package/@iasiv5/dsh-sidebar-pins)
![License](https://img.shields.io/badge/License-MIT-green)
![DSH](https://img.shields.io/badge/DSH-0.3.0--rc.2_%7C_0.3.0--rc.3_verified-2563eb)

[English summary](#english-summary) · 中文 · [GitHub](https://github.com/iasiv5/dsh-sidebar-pins)

在 DSH Web 侧栏里取消固定的插件面板，**刷新页面后依然保持隐藏**。

DSH 官方的侧栏把「取消固定」只保存在内存中（官方源码注释为 *held in memory until plugin reload*），刷新页面后收起的面板会重新出现。本插件把这份列表镜像到浏览器的 localStorage，侧栏启动时回放，取消固定从此跨刷新生效。「更多」菜单里的重新固定同样照常可用。

## 功能

- **记住取消固定**：点击插件行右侧的图钉，面板从侧栏收起；刷新页面、重新打开标签页后保持收起。
- **重新固定照常可用**：收起的面板会出现在「更多」菜单中，点它的固定按钮（悬停提示「固定到左侧栏」）即可回到侧栏，这一状态同样会被记住。
- **两条相互独立的策略**：一条通过 DSH 公开的侧栏槽位注册表回放（策略 A），一条在侧栏 store 创建时完成水合（策略 B）。两者写同一个存储键、互不冲突；任一条因 DSH 升级失效时，另一条仍能单独工作。
- **静默降级**：两条都失效时回到 DSH 官方行为（刷新即重置），不报错、不影响页面和其它插件。
- **旧数据自动迁移**：如果之前装过 `@rzcdz/dsh-sidebar-pins-persist`，本插件的存储键尚不存在时，首次启动会把旧列表迁入。
- **零配置、零网络**：纯前端插件，没有 Host 侧代码，不读取会话内容或凭据，不发起任何网络请求。

## 兼容性与前置要求

| 项目 | 要求或声明 |
|---|---|
| DSH | `>=0.3.0-rc.1`（包元数据声明的最低版本）；`0.3.0-rc.2` 已在隔离的 Web 宿主与生产 Web 实例上实测；`0.3.0-rc.3` 已在隔离的 Web 宿主上通过同一套四项行为验证（facade 标记在位、取消固定写入、刷新后保持隐藏、清除存储后恢复） |
| 客户端平台 | `web`。Desktop 尚未实测 |
| Node.js | `>=20`（仅安装与测试需要；运行时无依赖） |

## 安装

```sh
dsh plugin --profile web add @iasiv5/dsh-sidebar-pins
```

按 DSH 插件管理器的提示完成安装与生效；如提示需要重启 DSH Web，按提示重启后刷新页面。dsh-m 插件市场收录待定。

> 不要与 `@rzcdz/dsh-sidebar-pins-persist` 同时安装：两者会写入不同的存储键，无害但没有意义。

## 使用

1. 展开侧栏，在插件行右侧找到图钉按钮，点击即取消固定，面板从列表中收起。
2. 需要时，打开「更多」菜单，找到收起的面板，点它的固定按钮（悬停提示「固定到左侧栏」）即可回到侧栏。

「插件」这一行是 DSH 官方设计的固定入口，不能取消固定。

## 数据、隐私与安全

- **存储位置**：浏览器 localStorage，键名 `dsh-sidebar-pins:unpinned`，值为面板 id 组成的 JSON 数组。清除该站点的浏览器数据即恢复 DSH 官方行为。
- **作用范围**：按浏览器分别保存，不跨浏览器同步。
- **不触碰**：会话内容、凭据、DSH Host 配置与数据目录；不发起网络请求。

## 已知限制

- 两条策略都依赖 DSH 客户端的内部结构（侧栏槽位注册表与加载器）。DSH 升级后可能失效，失效时静默回到官方行为。
- 仅在 DSH Web 上实测；Desktop 尚未验证。
- 若 DSH 原生实现了取消固定的持久化，本插件会与之并存（无害但多余），届时建议卸载。

## 许可

[MIT](LICENSE)

---

## English summary

Sidebar pins keeps DSH Web sidebar panels you unpinned hidden after a page reload. DSH keeps the unpinned list in memory only, so panels come back on refresh; this plugin mirrors the list to the browser's `localStorage` (key `dsh-sidebar-pins:unpinned`) and replays it when the sidebar boots. Re-pinning from the More menu still works and is remembered too.

It uses two independent strategies that share one storage key: a replay through the public sidebar slot registry, and hydration of the pin store at creation time. If one breaks after a DSH upgrade, the other can still work alone; if both break, the plugin does nothing and DSH behaves as usual. Data stays in the browser: no network requests, no session content, no credentials.

Install for a DSH Web profile with `dsh plugin --profile web add @iasiv5/dsh-sidebar-pins`, then follow the DSH plugin manager's prompts. It requires DSH `>=0.3.0-rc.1`, has been verified on `0.3.0-rc.2` (isolated Web host and the production Web instance) and on `0.3.0-rc.3` (isolated Web host, same four-step behaviour check: facade mark present, unpin writes storage, hidden state survives reload, clearing storage restores the row); Web only, Desktop is untested, and needs no Node.js at runtime. Do not install it together with `@rzcdz/dsh-sidebar-pins-persist`. The Plugins entry cannot be unpinned by design, and because both strategies depend on DSH client internals, recheck the plugin after each DSH upgrade.
