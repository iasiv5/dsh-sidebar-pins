# AGENTS.md — dsh-sidebar-pins 仓约

侧栏「取消固定」持久化 DSH 插件（npm 发布版候选）。

## 机制红线（改代码前必读）

- **v0.2.0 双策略**：A＝槽位面（公开缝，思路致谢 rzcdz 1.1.0）＋ B＝加载器
  缝（stage-one + facade.load + require 私像）。规范存储键
  `dsh-sidebar-pins:unpinned`；水合时迁移 rzcdz 旧键
  `dsh.sidebar.panel-pins.unpinned.v1`。双策略操作同一 store 实例、回放幂
  等、镜像同键——并存是冗余不是冲突，**这个汇合性质不许破坏**。
- 拦截机制依赖 DSH client 模块加载器三处内部事实（0.3.0-rc.2 实证，见
  `client.js` 头注与 `01_docs/dsh-intall-know-how/062`）：
  ① `dsh.client.immediately: true` 的包在 stage-one 层、脚本先于一切 bundle；
  ② `window.__ModuleLoader__` facade 是可改写的普通对象（queue/live 两态）；
  ③ `@deepseek-ai/dsh-client-store` 被 shell staticLinked 内联且
  `Object.freeze`——所以用 require 私像（浅拷贝）而非原地改属性。
- **任何失败都必须静默降级**：facade 缺失/冻结、id 改名、store 形状变化、
  槽位注入面缺失——该策略变 no-op、另一条兜底，绝不许抛错到页面。测试里
  `storage failures degrade` 与 `absent or unusable slot face` 两条是这条
  红线的守卫，不许删。
- 指纹只认「恰好一个键 `unpinned` 且为数组」的初始态；conversation 包的
  views store 同形但拿不到私像（require 视线仅侧栏被包），两道隔离都不许拆。

## 测试与验证

- `npm test`（node --test，无 DOM 双打测试，19 条全绿才许动版本号；其中 `tests/package-shape.test.mjs` 守 DSH 列表展示契约：顶层 `icon` / `./icon` / `./locale/*.json` 导出、zh/en 键对齐、icon 为 36px 无底板自包含 SVG）。
- `bash check-seams.sh`（062 五条缝守卫：facade 引用/上游无 localStorage/immediately/createSnapshotStore/dist-tag；升级 DSH 后必跑）。
- 升级 DSH 后的验证：`× 一个插件行 → F5 → 不回来；「更多」里固定 → F5 → 不出现`；
  配 062 升级清单五条。
- 隔离宿主 e2e 探针：`.dsh-research/tmp-sidebar-pins-e2e/probe.cjs`（049 配方）。

## 发版纪律

- engines.dsh 只声明实测过的最低版本；机制缝变化时先在隔离端口复现再改声明。
- 每次升级 DSH 后跑一轮行为验证；上游原生实现持久化即按
  RETIREMENT 规则退役（删本地装机，仓库留档）。
- **勿与 rzcdz/dsh-sidebar-pins-persist 同装**（双镜像两键，无害无意义）。
- **发版（OIDC，无 token）**：bump `package.json` 版本 → 提交 → `git tag vX.Y.Z && git push origin vX.Y.Z`。`.github/workflows/publish.yml` 在 tag 上先校验 tag 与版本一致，再跑 `npm test`，最后 `npm publish --provenance`。信任关系以 `npm trust list @iasiv5/dsh-sidebar-pins` 复核（id `84c1575b-4529-46ce-84a9-a1edfb81363d`，绑定 `publish.yml`）。
- 在 main 上手动 `workflow_dispatch` 会因当前版本已发布而报 `You cannot publish over the previously published versions`；这是 OIDC 鉴权通过的证据，不是故障，不要为此改版本号。
