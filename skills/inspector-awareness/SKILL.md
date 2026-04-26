---
name: inspector-awareness
description: "会话开始时自动加载。定义 AI 何时应通过 MCP 查询 Inspector；修改代码前优先检查影响点。"
---

# Inspector 监察感知

Vibe Inspector 从 **Git 历史按需计算** 时间线、主题与影响点；仅 **AI 会话记录** 持久化在 `.inspector/sessions/`（可通过 `inspector_capture` 或 CLI `capture` 写入）。

## 核心原则

不要假设仓库里存在预生成的 `timeline.json` / `impact-graph.json`。应通过 **MCP 工具** 获取与当前任务相关的历史信息。

## 何时查询（通过 MCP）

### 修改代码前（强烈建议）

调用 **`inspector_impact`**，传入将修改的文件路径。根据返回的共变文件、约束与风险等级调整修改计划。

### 做技术决策前

调用 **`inspector_topic`**，传入功能域名（如 `auth`）或相关文件路径，查看历史里程碑与决策摘要。

### 会话开始时

若已配置 SessionStart hook，会运行 `npx vibe-inspector timeline --ai` 注入概览。否则主动调用 **`inspector_timeline`**。

## 查询优先级

1. **inspector_impact** — 改文件前
2. **inspector_topic** — 选方案前
3. **inspector_timeline** — 了解整体脉络
4. **inspector_detail** — 摘要不足时查看单条 commit 或 session 全文

## 会话结束时

总结意图、决策与约束，调用 **`inspector_capture`**（或 CLI `npx vibe-inspector capture`）写入 `.inspector/sessions/`，便于团队共享。

## Commit 时

生成 commit message 时遵循 **inspector-commit** Skill（Conventional Commits + Inspector trailers）。无需再维护 `.inspector/commits/` 等 sidecar 文件。
