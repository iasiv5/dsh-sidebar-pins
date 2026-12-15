# dsh-sidebar-pins（侧栏固定记忆）

让 **DSH web 侧栏的「插件取消固定」** 在刷新页面后仍然生效。

官方侧栏把「取消固定」存成一份纯内存列表（官方源码自述：*"In-memory pin
choices … held in memory until plugin reload"*），所以点掉插件行上的图钉后，
刷新页面插件就回来了。本插件把这份列表镜像到 `localStorage`，侧栏启动时
回放，取消固定从此跨刷新生效。从「更多」菜单重新固定也照常可用——本插件
只记录并回放官方 UI 的原生行为，不改变任何交互。

## 安装

dsh-m 市场收录待定；手动安装见 `docs/DETAIL.md`。

## 兼容性

- 平台：web client（Desktop 同栈未测）。
- `dsh.engines.dsh: >=0.3.0-rc.1`，实测 0.3.0-rc.2。
- 插件依赖 client 模块加载器的两处内部缝（stage-one `immediately` 层与
  `__ModuleLoader__` facade）。上游改动任一处即失效——设计上静默降级，
  绝不弄坏页面。若 DSH 原生实现了持久化，本插件应退役（与原生功能并存时
  它是 no-op）。

## 原理（简版）

1. stage-one 脚本包住 `window.__ModuleLoader__.load`，拦下侧栏 bundle 的注册。
2. 侧栏 factory 物化时包住它的 `require`：shell 内联且 `Object.freeze` 的
   共享 store 模块改不动，就喂给侧栏一份浅拷贝私像，其 `createSnapshotStore`
   认得 pins store（唯一以 `{ unpinned: [...] }` 形态创建的 store）。
3. 只劫持这一个 store：创建时从 `localStorage["dsh-sidebar-pins:unpinned"]`
   回放，之后每次 `set()` 镜像写回。

完整理由与降级契约见 `client.js` 头注。

## License

MIT
