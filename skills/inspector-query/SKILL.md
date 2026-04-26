---
name: inspector-query
description: "需要项目历史决策与上下文时使用。通过 MCP 渐进查询时间线、主题与详情。"
---

# Inspector 历史上下文查询

使用 **MCP 工具** 按需获取信息，避免一次性读取大量无关历史。

## 渐进式查询

### 第一层：时间线

调用 **`inspector_timeline`**（可选 `period` 如 `2026-03`）。  
得到按月摘要、提交数、会话侧决策计数与活跃约束列表。

### 第二层：主题 / 路径

调用 **`inspector_topic`**，传入：

- 功能域名（如 `auth`），或  
- 文件路径（如 `src/auth/login.ts`）

得到与该主题相关的里程碑与会话决策条目。

### 第三层：详情

当摘要不足时，调用 **`inspector_detail`**：

- commit：`inspector_detail` + `ref` = **完整 hash** 或 `git rev-parse` 可解析的 ref  
- session：`ref` = session UUID，或 `sessions/<id>.json`

## 注意事项

- 不要尝试读取 `.inspector/index/timeline.json` 等已废弃路径；时间线与影响点均由服务端从 Git 计算。
- 团队共享的**非 Git** 记忆在 `.inspector/sessions/`，通过 **`inspector_detail`** 或 **`inspector_capture`** 访问/写入。
