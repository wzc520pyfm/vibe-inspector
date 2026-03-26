# Vibe Inspector

> 双轨制 AI 代码监察员 -- 让 AI 拥有可溯源的工程记忆

Vibe Inspector 是一个 AI 原生的代码监察系统。它不是另一个 "记录 AI 做了什么" 的工具，而是 **让 AI 自己知道项目经历了什么** 的系统。

## 为什么需要 Vibe Inspector

AI 驱动编码面临一个结构性问题：**每次新对话，AI 都从零开始**。它不记得上次为什么这样写、哪些方案被否决过、哪些文件必须一起改。结果是 AI 反复踩坑、做出与历史决策矛盾的修改。

Vibe Inspector 通过双轨制索引解决这个问题：

- **第一轨 · Git 增强轨**：让每次 commit 不只记录"改了什么"，还记录"为什么改"
- **第二轨 · 对话上下文轨**：捕获 AI 对话中的意图、决策、约束，构建可搜索的时间线
- **影响点图谱**：AI 改代码前，自动告诉它"这个文件历史上和哪些文件一起改、有什么约束、踩过什么坑"

## 安装

### 方式一：npm 全局安装（推荐）

```bash
npm install -g vibe-inspector
```

安装后即可在任何项目中使用 `inspector` 命令。

### 方式二：从源码安装

```bash
git clone https://github.com/vibe-inspector/vibe-inspector.git
cd vibe-inspector
npm install && npm run build
npm link
```

### 方式三：作为 MCP Server 接入 AI 工具

在 Claude Desktop、Cursor 或其他 MCP 兼容工具中配置：

**Claude Desktop** (`~/.claude/claude_desktop_config.json`)：

```json
{
  "mcpServers": {
    "vibe-inspector": {
      "command": "inspector-mcp",
      "env": {
        "INSPECTOR_PROJECT_ROOT": "/你的项目路径"
      }
    }
  }
}
```

**Cursor** (Settings > MCP Servers)：

```json
{
  "vibe-inspector": {
    "command": "inspector-mcp",
    "env": {
      "INSPECTOR_PROJECT_ROOT": "/你的项目路径"
    }
  }
}
```

配置后 AI 将获得 5 个工具：`inspector_timeline`、`inspector_topic`、`inspector_impact`、`inspector_detail`、`inspector_capture`。

### 方式四：作为 Claude/Cursor Plugin（即将推出）

```bash
# Claude Code（提交市场审核后可用）
/plugin install vibe-inspector

# Cursor（提交市场审核后可用）
# 通过 Cursor 插件市场安装
```

Plugin 模式除 MCP 工具外，还提供 SessionStart hook（自动注入时间线）和四个 AI Skill。

## 快速开始

### 1. 初始化项目

```bash
cd your-project
inspector init
```

这会创建 `.inspector/` 目录并安装 Git post-commit hook。

### 2. 自动增强已有历史

```bash
inspector rebuild
```

从 Git 历史中回溯构建 commit 元数据、影响点图谱和时间线索引。

### 3. 正常开发

每次 `git commit` 后，post-commit hook 自动调用 `inspector enrich`，增强 commit 元数据。

### 4. 查看监察数据

```bash
inspector status              # 查看监察状态
inspector timeline            # 查看时间线概览
inspector timeline --ai       # AI 友好格式
inspector topic <name>        # 查看特定主题索引
inspector impact <file>       # 分析文件的影响点
inspector capture -s "摘要"   # 手动捕获会话上下文
```

## LLM 意图提取

Inspector 支持使用 LLM 从对话文本中提取结构化意图。设置环境变量启用：

```bash
# OpenAI
export OPENAI_API_KEY="sk-..."

# 或 Anthropic
export ANTHROPIC_API_KEY="sk-ant-..."

# 可选：自定义模型和基础 URL
export INSPECTOR_LLM_MODEL="gpt-4o-mini"
export INSPECTOR_LLM_BASE_URL="https://api.openai.com"
```

未配置 API Key 时自动降级为模板提取，不影响基础功能。

## AI Skill

作为 Plugin 安装后，Inspector 通过四个 Skill 为 AI 提供能力：

| Skill | 触发时机 | 用途 |
|-------|----------|------|
| `inspector-awareness` | 会话开始 | 定义何时查询 Inspector |
| `inspector-commit` | 生成 commit | 增强型 commit message + trailers |
| `inspector-query` | 需要历史上下文 | 时间线和主题查询，渐进式深入 |
| `inspector-impact` | 修改代码前 | 影响点分析，防止遗漏牵连 |

## MCP 工具

作为 MCP Server 运行时，暴露以下工具：

| 工具 | 用途 |
|------|------|
| `inspector_timeline` | 项目时间线概览 |
| `inspector_topic` | 按主题查询历史决策 |
| `inspector_impact` | 文件影响点分析 |
| `inspector_detail` | 读取完整的会话/commit 记录 |
| `inspector_capture` | 捕获当前会话上下文 |

## 数据存储

所有数据存储在项目的 `.inspector/` 目录中（建议纳入 Git 版本控制，以便团队共享）：

```
.inspector/
├── config.json              # 配置
├── commits/                 # 第一轨：增强型 commit 元数据
├── sessions/                # 第二轨：会话意图提取结果
└── index/
    ├── timeline.json        # 时间线概览（< 2KB，供 AI 快速加载）
    ├── topics/              # 按功能域组织的主题索引
    ├── impact-graph.json    # 影响点图谱（共变关系 + 约束）
    └── bridge.json          # commit ↔ session 双向映射
```

## 与其他工具的关系

| 维度 | Oobo | g4a | Entire | Vibe Inspector |
|------|------|-----|--------|----------------|
| 记录内容 | 统计元数据 | 推理链 | 会话快照 | 意图+决策+影响关系 |
| 服务对象 | 人类 | 人类+AI | 人类 | **AI 优先** |
| 索引能力 | 无 | 关键词搜索 | 检查点列表 | **分层索引+渐进式披露** |
| 影响分析 | 无 | 无 | 无 | **影响点图谱** |
| 接入方式 | CLI | CLI | CLI | **MCP Server + AI Plugin** |

Vibe Inspector 与 [Harness Engineering](https://harness-engineering.ai/) 是互补关系，定位于其七层架构中第 2-4 层的可观测性基础设施。

## 参与贡献

欢迎 PR 和 Issue。开发指南：

```bash
git clone https://github.com/vibe-inspector/vibe-inspector.git
cd vibe-inspector
npm install
npm run dev    # 监听模式编译
```

## License

MIT
