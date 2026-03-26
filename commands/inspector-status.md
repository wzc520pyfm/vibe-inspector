---
name: inspector-status
description: "查看 Vibe Inspector 的当前状态"
---

# /inspector-status

显示 Vibe Inspector 的当前状态信息。

## 执行方式

1. 检查 `.inspector/` 目录是否存在
2. 读取 `.inspector/config.json` 获取项目配置
3. 统计 `.inspector/commits/` 和 `.inspector/sessions/` 中的记录数量
4. 读取 `.inspector/index/timeline.json` 获取时间线概览
5. 以结构化格式呈现：
   - 项目名称和版本
   - 初始化时间
   - 已记录的提交数和会话数
   - 时间线摘要
   - 活跃约束列表
