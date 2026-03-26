---
name: inspector-query
description: "需要了解项目历史决策和上下文时使用。提供时间线查询和主题查询能力，支持渐进式深入。"
---

# Inspector 历史上下文查询

项目的开发历史中包含大量对当前工作有价值的信息：历史决策、被否决的方案、发现的约束。本 Skill 指导你如何高效地利用 Inspector 的索引系统获取这些信息。

## 三层索引 — 渐进式披露

Inspector 采用分层索引设计，你不需要一次性加载所有历史。

### 第一层：时间线概览

文件：`.inspector/index/timeline.json`

体积极小（< 2KB），包含：
- 按月汇总的开发摘要
- 每个时段的关键决策数量和提交数量
- 当前活跃的约束列表

**何时使用**：会话开始时。通常已通过 session-start hook 自动注入。

### 第二层：主题索引

文件：`.inspector/index/topics/<topic>.json`

按功能域组织的决策和变更索引，每条包含时间、摘要、涉及文件和详情指针。

**何时使用**：当你确定当前任务涉及某个功能域后。例如正在处理认证相关的需求时，读取 `topics/auth.json`。

### 第三层：完整记录

文件：`.inspector/sessions/<id>.json` 或 `.inspector/commits/<hash>.json`

完整的会话意图提取或 commit 详细元数据。

**何时使用**：当第二层索引中的摘要不够，你需要了解某个决策的完整背景时。

## 查询流程

```
1. 确定当前任务涉及的功能域
   ↓
2. 读取对应的主题索引 (.inspector/index/topics/<topic>.json)
   ↓
3. 在索引中寻找相关条目
   ├── decision: 历史上做过的决策
   ├── failed_attempt: 历史上失败的尝试
   ├── constraint: 发现的约束
   └── milestone: 里程碑事件
   ↓
4. 如需完整上下文，通过 detail_ref 读取完整记录
```

## 查找主题的方法

如果你不确定应该查询哪个主题：

1. **按文件路径推断**：如果你要修改 `src/auth/login.ts`，尝试查询 `auth` 主题
2. **按目录结构推断**：文件的父目录名通常是主题名
3. **浏览所有主题**：列出 `.inspector/index/topics/` 目录中的所有 JSON 文件

## 注意事项

- 不要一次性读取所有索引文件，按需加载
- 重点关注 `failed_attempt` 类型的条目——这些是最有价值的历史教训
- `active_constraints` 列表中的约束是当前仍然有效的规则，修改代码时必须遵守
