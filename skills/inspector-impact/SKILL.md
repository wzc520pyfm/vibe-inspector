---
name: inspector-impact
description: "修改代码前使用。通过 MCP inspector_impact 从 Git 计算共变、约束与风险，防止遗漏牵连点。"
---

# Inspector 影响点分析

在修改任何文件前，先调用 MCP 工具 **`inspector_impact`**，参数为**仓库内相对路径**（如 `src/auth/login.ts`）。

## 返回字段如何解读

- **cochange_files.high**：共变率较高，修改目标文件时极可能需一并查看或修改。
- **cochange_files.medium**：中等关联，建议检查是否受影响。
- **active_constraints**：来自已保存会话等渠道的约束提示。
- **risk_level**：综合共变与约束的粗粒度风险。

## 需要更多上下文时

若返回中引用了会话或需核对某次提交全文，使用 **`inspector_detail`**，传入 session id、commit hash，或 `sessions/<id>.json` 形式的 ref。

## 数据来源

共变与提交维度由 **Git 历史实时计算**；不依赖本地预生成的 `impact-graph.json`。大型仓库单次查询可能稍慢，属正常现象。
