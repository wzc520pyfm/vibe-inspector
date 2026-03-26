---
name: inspect
description: "查询项目的 Inspector 监察数据"
---

# /inspect

查询 Vibe Inspector 的监察数据。

## 用法

- `/inspect timeline` - 查看项目时间线概览
- `/inspect topic <name>` - 查看特定主题的历史索引
- `/inspect impact <file>` - 分析文件的影响点
- `/inspect status` - 查看 Inspector 状态

## 执行方式

根据用户的请求，读取对应的 `.inspector/` 目录下的 JSON 文件，解析后以结构化格式呈现给用户。

如果 `.inspector/` 目录不存在，提示用户运行 `inspector init` 初始化。
