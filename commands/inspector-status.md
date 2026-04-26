---

## name: inspector-status
description: "查看 Vibe Inspector 的当前状态"

# /inspector-status

显示 Vibe Inspector 的当前状态。

## 执行方式

请在 Git 仓库根目录运行：

```bash
npx vibe-inspector status
```

输出包括：工具版本、项目显示名（来自 remote 或目录名）、Git 提交数、已保存的会话文件数量（`.inspector/sessions/`）。

时间线摘要如需展示，可再运行：`npx vibe-inspector timeline --ai`。
