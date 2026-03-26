---
name: inspector-commit
description: "生成 AI commit 时使用。结合当前对话上下文生成增强型 commit message，附加 Inspector trailers 和 sidecar 元数据。"
---

# Inspector 增强型 Commit

在 AI 驱动的编码中，commit message 不应只是 diff 的机械概括。它应当记录意图、决策和约束，供未来的 AI 查阅。

## 当你准备 Commit 时

### 1. 回顾对话上下文

在生成 commit message 前，回顾当前对话中：
- 本次修改的**核心意图**是什么（不是"改了什么"，而是"为什么改"）
- 做了哪些**决策**（选择了方案 A 而非方案 B，原因是什么）
- 发现了哪些**约束**（未来修改时必须遵守的规则）

### 2. 生成增强型 Commit Message

使用 Conventional Commits 格式，并附加 Inspector trailers：

```
<type>(<scope>): <简短描述>

<详细说明：为什么做这个修改，考虑了什么>

Inspector-Session: <当前会话 ID>
Inspector-Intent: <一句话意图摘要>
Inspector-Impact: <受影响的关键文件，逗号分隔>
Inspector-Constraint: <发现或遵守的约束 ID>
```

### 3. 创建 Sidecar 元数据

在 `.inspector/commits/<hash>.json` 中创建详细元数据文件：

```json
{
  "commit_hash": "<hash>",
  "timestamp": "<ISO 时间>",
  "session_id": "<会话 ID>",
  "intent": {
    "summary": "意图摘要",
    "motivation": "为什么需要这个修改",
    "category": "feature|fix|refactor|docs|test|chore"
  },
  "impact": {
    "files_changed": ["file1.ts", "file2.ts"],
    "cochange_candidates": ["可能需要一起修改的文件"],
    "constraints_applied": ["遵守的约束 ID"]
  },
  "context_refs": {
    "decisions": ["决策引用"],
    "related_commits": ["相关 commit hash"],
    "failed_attempts": ["失败尝试引用"]
  }
}
```

### 4. 更新桥接映射

在 `.inspector/index/bridge.json` 中添加本次 commit hash 与 session ID 的映射。

## Trailer 字段说明

| Trailer | 用途 |
|---------|------|
| Inspector-Session | 产生此 commit 的 AI 对话会话 ID |
| Inspector-Intent | 一句话描述修改的核心意图 |
| Inspector-Impact | 受此修改影响的关键文件列表 |
| Inspector-Constraint | 本次 commit 遵守或发现的约束 |

## 注意事项

- Intent 应当描述"为什么"而非"做了什么"。Diff 已经记录了做了什么。
- 如果本次修改是因为历史约束的要求，在 Constraint 中引用它。
- 如果本次修改与之前失败的尝试相关，在 context_refs.failed_attempts 中记录。
