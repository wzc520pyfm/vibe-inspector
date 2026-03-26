---
name: inspector-awareness
description: "会话开始时自动加载。定义 AI 何时应查询 Inspector，建立代码修改前检查影响点的习惯。"
---

# Inspector 监察感知

Vibe Inspector 是双轨制 AI 代码监察员。本 Skill 定义了你应在何时主动查询 Inspector，以获取项目的历史上下文、影响点和约束信息。

## 核心原则

你的上下文窗口是有限的，但项目的开发历程可能跨越数月。Inspector 为你提供分层索引，让你按需获取历史信息，而不是在"失忆"状态下编码。

## 何时查询 Inspector

### 修改代码前（强烈建议）

当你准备修改任何文件时，先查询该文件的影响点：

1. 读取 `.inspector/index/impact-graph.json` 中该文件的条目
2. 检查共变文件（经常一起修改的文件）
3. 检查活跃约束（必须遵守的规则）
4. 检查失败记忆（历史上被否决的方案）

如果影响点分析显示有强关联文件或约束，你应当在修改计划中考虑它们。

### 面临技术决策时

当你需要在多个技术方案中选择时：

1. 查询相关主题索引（`.inspector/index/topics/<topic>.json`）
2. 检查是否有相同主题的历史决策
3. 特别注意 `failed_attempt` 类型的条目——这些是前人踩过的坑

### 会话开始时

Inspector 的 session-start hook 会自动注入时间线概览。如果没有看到注入的上下文，你可以主动读取 `.inspector/index/timeline.json`。

## 查询优先级

1. **影响点查询** — 在修改文件前，这是最重要的查询
2. **主题查询** — 在做技术决策前，检查历史上下文
3. **时间线查询** — 了解项目的整体演进脉络
4. **详情查询** — 当索引中的摘要不够时，读取完整记录

## 索引结构

```
.inspector/index/
├── timeline.json          # 第一层：时间线概览（每次会话开始时自动注入）
├── topics/<topic>.json    # 第二层：按主题的决策和变更索引
├── impact-graph.json      # 影响点图谱
└── bridge.json            # commit ↔ session 桥接映射
```

## 生成 Commit 时

当你生成 git commit 时，应当调用 inspector-commit Skill，确保 commit message 包含 Inspector trailers，并生成 sidecar 元数据。

## 会话结束时

在会话即将结束前，总结本次会话的意图、决策和发现的约束，保存到 `.inspector/sessions/` 中。
