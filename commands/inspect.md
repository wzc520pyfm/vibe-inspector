---

## name: inspect
description: "查询项目的 Inspector 监察数据"

# /inspect

查询 Vibe Inspector 的监察数据（时间线、主题、影响点由 **Git 实时计算**；会话数据在 `.inspector/sessions/`）。

## 用法

建议通过终端在项目根目录执行（与 MCP 使用相同逻辑）：

- `/inspect timeline` — 提示用户运行：`npx vibe-inspector timeline` 或 `npx vibe-inspector timeline --ai`
- `/inspect topic <name>` — `npx vibe-inspector topic <name>`
- `/inspect impact <file>` — `npx vibe-inspector impact <file>`
- `/inspect status` — `npx vibe-inspector status`

或在支持 MCP 的环境中直接调用 `inspector_timeline` / `inspector_topic` / `inspector_impact` 工具。

## 说明

- 不要求仓库内存在 `.inspector/index/timeline.json` 等文件。
- 若需持久化本次对话的决策与约束，使用 `inspector_capture` MCP 或 `npx vibe-inspector capture`。
