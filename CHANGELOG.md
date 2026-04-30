# Changelog

## [0.4.1] - 2026-04-26

### Added

- CLI `uninstall-hook`：删除旧版在仓库中安装的 `post-commit`（识别 `Vibe Inspector` / `inspector enrich` / `vibe-inspector enrich` 脚本）。
- `install` 结束时提示：若仍存在旧 hook，可运行 `npx vibe-inspector uninstall-hook`。

## [0.4.0] - 2026-04-26

### Changed

- **BREAKING**: 时间线、主题、影响点与 commit 详情改为 **从 Git 历史按需计算**（`src/lib/git-query.ts`），不再写入 `.inspector/commits/`、`.inspector/index/` 等预计算文件。
- SessionStart hook 改为执行 `npx vibe-inspector timeline --ai`，不再读取 `timeline.json`。

### Removed

- **BREAKING**: CLI 命令 `init`、`enrich`、`rebuild`；`npx vibe-inspector install` 不再初始化项目或安装 post-commit hook。
- 删除 `index-builder`、`impact`（持久化图谱）、`query`（读盘索引）模块；`store` 仅保留会话读写。

### Added

- `ensureSessionStorage`：首次 `capture` / `inspector_capture` 时创建 `.inspector/sessions/` 与 `.inspector/.gitignore`（忽略 `hook.log`）。

## [0.3.1] - 2026-03-31

### Fixed

- post-commit hook 静默吞错问题：改为写日志到 `.inspector/hook.log`，附带时间戳
- `enrich` 后不更新 `timeline.json` 的问题：每次 enrich 自动增量重建时间线

### Added

- post-commit hook 增加 `npx --yes vibe-inspector enrich` 作为第三回退路径
- `inspector init` 完成后自动验证 hook 安装状态和 inspector 可达性

## [0.3.0] - 2026-03-27

### Changed

- MCP Server 无需手动配置项目路径，自动使用当前工作区
- 支持 `npx vibe-inspector --mcp` 零安装启动 MCP Server

### Removed

- 移除独立 LLM 意图提取模块（不再需要额外 API Key，意图由 AI 自身通过 MCP/Skill 提交）

## [0.2.0] - 2026-03-26

### Added

- MCP Server 模式：通过 stdio 暴露 5 个工具（timeline/topic/impact/detail/capture）
- 跨平台 polyglot hook 脚本（run-hook.cmd），支持 Windows Git Bash 和 WSL
- enrich 和 capture 命令自动更新 bridge.json 桥接映射
- inspector-mcp 可执行入口

## [0.1.0] - 2026-03-26

### Added

- 项目初始化，双轨制架构设计
- 第一轨 MVP：Git 增强（commit 元数据、sidecar JSON、Git trailers）
- 第二轨 MVP：会话索引（会话捕获、意图提取、时间线索引）
- 影响点图谱：共变分析、约束追踪、失败记忆
- CLI 工具：init, status, timeline, topic, impact, capture, rebuild, enrich
- Claude Plugin / Cursor Plugin 支持
- 四个 AI Skill：inspector-awareness, inspector-commit, inspector-query, inspector-impact
- SessionStart hook：会话开始时自动注入时间线概览
- 架构设计文档