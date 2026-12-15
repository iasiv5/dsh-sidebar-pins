# AGENTS.md — dsh-sidebar-pins 仓约

侧栏「取消固定」持久化 DSH 插件（npm 发布版候选）。

## 机制红线（改代码前必读）

- 拦截机制依赖 DSH client 模块加载器三处内部事实（0.3.0-rc.2 实证，见
  `client.js` 头注与 `01_docs/dsh-intall-know-how/` 本仓升know-how）：
  ① `dsh.client.immediately: true` 的包在 stage-one 层、脚本先于一切 bundle；
  ② `window.__ModuleLoader__` facade 是可改写的普通对象（queue/live 两态）；
  ③ `@deepseek-ai/dsh-client-store` 被 shell staticLinked 内联且
  `Object.freeze`——所以用 require 私像（浅拷贝）而非原地改属性。
- **任何失败都必须静默降级**：facade 缺失/冻结、id 改名、store 形状变化，
  插件变 no-op，绝不许抛错到页面。测试里 `storage failures degrade` 一条
  是这条红线的守卫，不许删。
- 指纹只认「恰好一个键 `unpinned` 且为数组」的初始态；conversation 包的
  views store 同形但拿不到私像（require 视线仅侧栏被包），两道隔离都不许拆。

## 测试与验证

- `npm test`（node --test，无 DOM 双打测试，10 条全绿才许动版本号）。
- 升级 DSH 后的验证：`× 一个插件行 → F5 → 行不回来；「更多」里固定 → F5 → 不出现`。
- localStorage 键：`dsh-sidebar-pins:unpinned`（JSON 字符串数组）。

## 发版纪律

- engines.dsh 只声明实测过的最低版本；机制缝变化时先在隔离端口复现再改声明。
- 每次升级 DSH 后跑一轮行为验证；上游原生实现持久化即按
  RETIREMENT 规则退役（删本地装机，仓库留档）。
