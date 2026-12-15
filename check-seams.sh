#!/usr/bin/env bash
# check-seams.sh — dsh-sidebar-pins 上游兼容缝守卫（know-how 062 升级清单五条）
# 用法：bash check-seams.sh [DSH_RUNTIME_ROOT]
# 默认 runtime 根：$HOME/.local/share/dsh-runtime/node_modules
# 退出码：0 = 五条全绿；1 = 有红（每条红都附复现指引）
set -uo pipefail

RUNTIME_ROOT="${1:-$HOME/.local/share/dsh-runtime/node_modules}"
fail=0

echo "== 1. 侧栏 bundle 仍走 facade 注册（bundle 内 __ModuleLoader__ 引用）=="
SIDEBAR_BUNDLE=$(ls -d "$RUNTIME_ROOT/.pnpm/@deepseek-ai+dsh-client-ui-sidebar@"* 2>/dev/null | grep -v browser | head -1)
if [ -z "${SIDEBAR_BUNDLE:-}" ]; then
  echo "  ✖ 找不到侧栏包目录（runtime 路径变了？）"; fail=1
else
  N=$(grep -c "__ModuleLoader__" "$SIDEBAR_BUNDLE/node_modules/@deepseek-ai/dsh-client-ui-sidebar/lib/client.js" 2>/dev/null); N=${N:-0}
  if [ "$N" -ge 1 ]; then echo "  ✓ 引用数 $N"; else echo "  ✖ bundle 不再走 facade——策略 B 失效，策略 A 兜底"; fail=1; fi
fi

echo "== 2. 上游仍未原生持久化（bundle 内 localStorage 计数应为 0）=="
if [ -n "${SIDEBAR_BUNDLE:-}" ]; then
  N=$(grep -c "localStorage" "$SIDEBAR_BUNDLE/node_modules/@deepseek-ai/dsh-client-ui-sidebar/lib/client.js" 2>/dev/null); N=${N:-0}
  if [ "$N" -eq 0 ]; then echo "  ✓ 计数为 0（本插件仍在役）"
  else echo "  ⚠ 计数 $N > 0——上游可能已原生实现持久化！读 060 §8 判原生实现，按 RETIREMENT 退役本插件"; fail=1; fi
fi

echo "== 3. stage-one immediately 机制在位 =="
MANIFEST=$(ls -d "$RUNTIME_ROOT/.pnpm/@deepseek-ai+dsh-client-modules@"* 2>/dev/null | head -1)
if [ -z "${MANIFEST:-}" ]; then
  echo "  ✖ 找不到 client-modules 目录"; fail=1
else
  N=$(grep -c "immediately" "$MANIFEST/node_modules/@deepseek-ai/dsh-client-modules/src/client/manifest.ts" 2>/dev/null); N=${N:-0}
  if [ "$N" -ge 1 ]; then echo "  ✓ 机制在位"; else echo "  ✖ manifest 不再有 immediately——策略 B 失效，策略 A 兜底"; fail=1; fi
fi

echo "== 4. pins store 形状未变（createSnapshotStore({unpinned: 数组}) 仍在）=="
if [ -n "${SIDEBAR_BUNDLE:-}" ]; then
  N=$(grep -c "createSnapshotStore" "$SIDEBAR_BUNDLE/node_modules/@deepseek-ai/dsh-client-ui-sidebar/lib/client.js" 2>/dev/null); N=${N:-0}
  if [ "$N" -ge 1 ]; then echo "  ✓ createSnapshotStore 引用数 $N"; else echo "  ✖ store 创建路径变了——策略 B 指纹可能失配"; fail=1; fi
fi

echo "== 5. dist-tag 核对（next 勿信 latest）=="
NEXT=$(npm view @deepseek-ai/dsh dist-tags.next 2>/dev/null || echo "")
if [ -n "$NEXT" ]; then
  INSTALLED=$(node -p "require('$RUNTIME_ROOT/@deepseek-ai/dsh/package.json').version" 2>/dev/null || echo "")
  if [ "$NEXT" = "$INSTALLED" ]; then echo "  ✓ next=$NEXT = 装机版（无更新版待适配）"
  else echo "  ⚠ next=$NEXT ≠ 装机版 $INSTALLED——有新版本，按 060 升级轮处理"; fail=1; fi
else
  echo "  ✖ npm view 失败（离线？）"; fail=1
fi

echo "== 6.（补充）双策略 debug 面在 3080 在位 =="
# 仅在宿主可达时执行；不阻塞退出码（3080 可能未起）
CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "http://127.0.0.1:3080/" 2>/dev/null || echo 000)
if [ "$CODE" = "200" ]; then echo "  ✓ 宿主在线（行为验证见 062 探针配方）"; else echo "  - 宿主未在线（本机未起时跳过）"; fi

echo
if [ "$fail" -eq 0 ]; then echo "✓ check-seams.sh：五条全绿"; else echo "✖ check-seams.sh：有红项，按各条指引处理"; fi
exit "$fail"
