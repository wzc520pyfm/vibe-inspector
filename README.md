# Vibe Inspector

> 双轨制 AI 代码监察员 -- 让 AI 拥有可溯源的工程记忆

Vibe Inspector 是一个 AI 原生的代码监察系统。它不是另一个 "记录 AI 做了什么" 的工具，而是 **让 AI 自己知道项目经历了什么** 的系统。

## 核心概念

**双轨制架构**

- **第一轨 · Git 增强轨**：在 AI 产生 commit 时，结合对话上下文生成增强型 commit 元数据，构建影响点图谱。
- **第二轨 · 对话上下文轨**：捕获 AI 对话中的意图、决策、约束，构建可搜索的时间线索引。

**索引优先 · 渐进式披露**

项目可能有数千次 commit，但 AI 的上下文窗口有限。Inspector 提供三层索引：

1. **时间线概览**（< 2KB）— 每次会话开始时自动注入
2. **主题索引** — AI 按功能域按需加载
3. **完整记录** — AI 根据索引中的指针逐条读取

**影响点图谱**

AI 修改代码前，Inspector 提供：共变文件、历史约束、失败记忆，防止遗漏牵连点。

## 安装

```bash
# Claude Code
/plugin install vibe-inspector

# Cursor
# 通过 Cursor 插件市场安装

# 或作为 npm 包
npm install -g vibe-inspector
```

## 使用

### 初始化项目

```bash
inspector init
```

### CLI 命令

```bash
inspector status              # 查看监察状态
inspector timeline            # 查看时间线概览
inspector timeline --ai       # AI 友好格式
inspector topic <name>        # 查看特定主题索引
inspector impact <file>       # 分析文件的影响点
inspector capture -s "摘要"   # 手动捕获会话上下文
inspector rebuild             # 从历史数据重建索引
inspector enrich              # 增强最近一次提交
```

### 作为 AI Plugin

安装后，Inspector 通过四个 Skill 为 AI 提供能力：

| Skill | 用途 |
|-------|------|
| `inspector-awareness` | 会话开始时自动加载，定义何时查询 |
| `inspector-commit` | 生成包含 Trailers 的增强型 commit |
| `inspector-query` | 时间线和主题查询，渐进式深入 |
| `inspector-impact` | 修改代码前的影响点分析 |

## 数据存储

所有数据存储在项目的 `.inspector/` 目录中：

```
.inspector/
├── config.json              # 配置
├── commits/                 # 第一轨：增强型 commit 元数据
├── sessions/                # 第二轨：会话意图提取结果
└── index/
    ├── timeline.json        # 时间线概览
    ├── topics/              # 主题索引
    ├── impact-graph.json    # 影响点图谱
    └── bridge.json          # commit ↔ session 映射
```

## 与其他工具的关系

| 维度 | Oobo | g4a | Entire | Vibe Inspector |
|------|------|-----|--------|----------------|
| 记录内容 | 统计元数据 | 推理链 | 会话快照 | 意图+决策+影响关系 |
| 服务对象 | 人类 | 人类+AI | 人类 | **AI 优先** |
| 索引能力 | 无 | 关键词搜索 | 检查点列表 | **分层索引+渐进式披露** |
| 影响分析 | 无 | 无 | 无 | **影响点图谱** |

Vibe Inspector 与 [Harness Engineering](https://harness-engineering.ai/) 是互补关系，定位于其七层架构中第 2-4 层的可观测性基础设施。

## License

MIT
