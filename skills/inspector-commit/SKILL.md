---
name: inspector-commit
description: "生成 AI commit 时使用。结合对话上下文写出有意义的 Conventional Commits，并附加 Inspector trailers（意图与影响）。"
---

# Inspector 增强型 Commit

Commit message 应记录**为什么**改、**影响哪些关键路径**，便于他人与未来的 AI 理解；详细共变关系由 **`inspector_impact`** 等 MCP 从 Git 按需计算，无需手写 sidecar JSON。

## 准备 Commit 时

### 1. 回顾对话上下文

- 本次修改的**核心意图**（不是 diff 复述）
- **决策**（为何选 A 不选 B）
- **约束**（后续必须遵守的规则）

### 2. Commit message 格式

使用 Conventional Commits，并在正文或 footer 中加入 Inspector trailers（按需选用）：

```
<type>(<scope>): <简短描述>

<详细说明：动机与权衡>

Inspector-Session: <可选：会话 ID 或留空>
Inspector-Intent: <一句话意图>
Inspector-Impact: <关键受影响文件，逗号分隔>
Inspector-Constraint: <可选：约束简述或 ID>
```

### 3. 会话级记忆（可选）

若本次对话有应跨会话保留的决策或约束，在 commit 前后调用 **`inspector_capture`**，将摘要写入 `.inspector/sessions/`（可纳入 Git 与团队共享）。

## Trailer 说明

| Trailer | 用途 |
|---------|------|
| Inspector-Session | 关联的 AI 会话标识（若有） |
| Inspector-Intent | 一句话意图 |
| Inspector-Impact | 关键受影响文件列表 |
| Inspector-Constraint | 本次遵守或新发现的约束 |

## 注意事项

- Intent 写「为什么」，不要重复 diff 已表达的内容。
- 不必创建 `.inspector/commits/<hash>.json` 或修改 `bridge.json`；历史索引由工具从 Git 计算。
