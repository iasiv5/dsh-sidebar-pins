# dsh-sidebar-pins（侧栏固定记忆）

让 **DSH web 侧栏的「插件取消固定」** 在刷新页面后仍然生效。

官方侧栏把「取消固定」存成一份纯内存列表（官方源码自述：*"In-memory pin
choices … held in memory until plugin reload"*），所以点掉插件行上的图钉后，
刷新页面插件就回来了。本插件把这份列表镜像到 `localStorage`，侧栏启动时
回放，取消固定从此跨刷新生效。从「更多」菜单重新固定也照常可用——本插件
只记录并回放官方 UI 的原生行为，不改变任何交互。

## 双策略（v0.2.0）

一个存储键、两条独立缝：上游改坏任何一条，另一条兜底；两条都失效则静默
退回官方行为，绝不弄坏页面。

- **槽位面策略**（思路来自
  [rzcdz/dsh-sidebar-pins-persist](https://github.com/rzcdz/dsh-sidebar-pins-persist)，
  其 1.1.0 已在 0.3.0-rc.2 实证可行）：监听公开的 `sidebar` 槽位注册表，
  调条目 `inject()` 注入面拿官方 `setPinned` 与实时列表，回放已存 id 并
  镜像后续变化；官方守卫保证回放幂等。
- **加载器缝策略**：以 stage-one（`immediately`）脚本包住
  `window.__ModuleLoader__.load`，给侧栏喂共享 store 模块的浅拷贝私像，
  在 store 创建时完成水合。

两策略天然汇合：操作的是同一个 store 实例，回放幂等，镜像写同一个键。
规范存储键为 `dsh-sidebar-pins:unpinned`；首次水合时若存在 rzcdz 插件的
旧键（`dsh.sidebar.panel-pins.unpinned.v1`）会自动迁移。

## 兼容性

- 平台：web client（Desktop 同栈未测）。
- `dsh.engines.dsh: >=0.3.0-rc.1`，0.3.0-rc.2 隔离宿主 e2e 实测（四判据）。
- **勿与 rzcdz 插件同装**：两者会把同一状态镜像进两个不同的键——无害但无意义。
- 若 DSH 原生实现持久化，本插件应退役：与原生功能并存时它是 no-op。

## 安装

dsh-m 市场收录待定；手动安装见 `docs/DETAIL.md`。

## 原理（简版）

1. **加载器缝（水合器）**：stage-one 脚本包住 `window.__ModuleLoader__.load`
   拦下侧栏 bundle 注册；其 factory 物化时包住 `require`，对共享
   （staticLinked 内联且 `Object.freeze` 的）`@deepseek-ai/dsh-client-store`
   模块喂浅拷贝私像，其 `createSnapshotStore` 认得 pins store——唯一以
   `{ unpinned: [...] }` 形态创建的 store——创建时水合。
2. **槽位面策略（回放 + 镜像）**：插件监听公开 `sidebar` 槽位注册表，壳注册
   时其 `inject()` 注入面给出官方 `setPinned` 与实时列表，回放并镜像落盘。
3. 任一条缝单独即可工作；双缝并存覆盖「上游改坏其中一条」的发布。

完整理由与降级契约见 `client.js` 头注。

## License

MIT
