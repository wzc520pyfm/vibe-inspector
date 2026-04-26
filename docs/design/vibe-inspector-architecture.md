# Vibe Inspector 架构设计文档

> 双轨制 AI 代码监察员 -- 让 AI 拥有可溯源的工程记忆

---

## 0. 与当前实现的关系（重要）

当前代码实现已演进为：**MCP / CLI 从 Git 历史按需计算** 时间线、主题与文件影响点；**不再**默认写入 `.inspector/commits/`、`.inspector/index/*.json`，也**不再**依赖 post-commit `enrich` 与 `inspector rebuild`。团队可选地仅将 **`.inspector/sessions/`** 纳入版本控制以共享 AI 会话记忆。

本文档下文仍保留「预计算索引 + Git hook」的原始设计叙述，便于理解产品愿景与历史决策；阅读时请以 README 与 `src/lib/git-query.ts` 为准对照。

---

## 1. 愿景与定位

### 1.1 问题陈述

AI 驱动的软件开发面临一个结构性矛盾：

- **代码是持续迭代的**。今天正确的实现在明天可能因需求变化、依赖升级或架构演进而变得不正确。
- **AI 的上下文窗口是有限的**。每次新对话，AI 都从零开始，无法"记得"上次为什么这样写、当时考虑了哪些约束、哪些方案被否决过。
- **Git commit 信息不可靠**。AI 书写的 commit message 往往是对 diff 的机械概括（"update files"、"fix bug"），丢失了对话中讨论的意图、权衡和决策链。

结果是：每一次新的 AI 编码会话都在"失忆"状态下工作，反复踩同样的坑、重新发现同样的约束、做出与历史决策矛盾的修改。

**Vibe Inspector 的目标**：构建一套机制，让 AI 在修改代码时能够感知整个软件的开发历程 -- 不是一次性灌入所有历史，而是通过索引按需获取，形成 AI 自我感知的反馈闭环。

### 1.2 与 Harness Engineering 的关系

Harness Engineering（2026）是一个宏观学科，关注如何构建约束、通知、验证和纠正 AI Agent 的系统体系。其七层架构如下：

```
┌─────────────────────────────────┐
│ 第1层: 人类监督                  │  审批、评审、方向把控
├─────────────────────────────────┤
│ 第2层: 规范工具                  │  结构化需求、任务 DAG
├─────────────────────────────────┤
│ 第3层: 生命周期平台              │  端到端管理        ◄── Vibe Inspector
├─────────────────────────────────┤                        在此区间提供
│ 第4层: 任务运行器                │  Issue → Agent → PR     可观测性
├─────────────────────────────────┤
│ 第5层: 编排器                    │  worktree 隔离、并行
├─────────────────────────────────┤
│ 第6层: 框架/运行时              │  原语、持久化基础设施
├─────────────────────────────────┤
│ 第7层: 编码代理                  │  商品化的 LLM 模型
└─────────────────────────────────┘
```

**Vibe Inspector 的定位**：第 2-4 层的**可观测性基础设施**。它不替代 harness 的任何组件，而是为整个 harness 提供"代理可读性钩子"和"反馈循环"能力。具体来说：

- **约束（Constrain）**：Inspector 不直接约束 AI，但通过暴露历史决策和影响点，间接约束 AI 不做出与历史矛盾的修改。
- **通知（Inform）**：Inspector 的核心能力 -- 按需向 AI 提供项目的开发历程、决策上下文、影响关系。
- **验证（Verify）**：Inspector 的影响点图谱可以作为验证的输入 -- "你改了 X，但历史上 X 与 Y 有强关联，你是否考虑了 Y？"
- **纠正（Correct）**：通过历史对话记录，Inspector 可以指出"上次你也尝试过这个方案，被否决了，原因是……"

两者的关系是**互补**的。Harness Engineering 是屋顶，Vibe Inspector 是其中的梁柱之一。

### 1.3 与现有工具的对比

当前已有三个工具在解决 AI 编码的可追溯性问题。以下逐一分析差异：

**Oobo**

Oobo 的核心是 Anchor（锚点），通过 Git orphan branch 同步，扩展 commit 的元数据（session UUID、token 统计、代码归属比、模型来源）。另有本地 SQLite 存储跨项目的开发者记忆。

- 优势：Rust 实现，性能出色；透明拦截 Git 操作，零读开销；跨工具支持（Cursor/Windsurf/Aider/Claude Code）。
- 局限：Anchor 本质是**统计型元数据**（谁写的、用了多少 token），而非**语义型记录**（为什么这样写、考虑了什么替代方案）。它帮助人类理解代码归属，但不帮助 AI 理解历史决策。

**g4a (Git for AI Agents)**

g4a 在仓库内创建 `.g4a/` 目录，记录 AI 的推理链（读了哪些文件、尝试了哪些方案、做了什么决定），提供 `g4a why` 命令按关键词搜索决策历史。

- 优势：记录了推理过程而非仅仅元数据；无需服务端，纯本地 Git；`g4a why` 的搜索能力直接有用。
- 局限：记录是**平铺的** -- 所有推理链平等地堆在 `.g4a/` 中，没有索引层级、没有时间线结构、没有影响点关联。随着项目增长，AI 无法高效定位"我现在改的这段代码，历史上经历了什么"。

**Entire**

Entire 将 AI 会话捕获为 Git 检查点（checkpoint），通过 shadow branch 和 `entire/checkpoints/v1` 分支存储，支持回滚和恢复。

- 优势：与 Git 工作流深度集成；检查点可回滚；会话自动摘要。
- 局限：**检查点是快照，不是索引**。它保存了"某个时刻的完整状态"，但不提供"从 A 到 B 经历了什么决策"的结构化查询能力。AI 不能通过检查点高效地理解代码演进的因果链。

**Vibe Inspector 的差异化**


| 维度   | Oobo   | g4a    | Entire | Vibe Inspector         |
| ---- | ------ | ------ | ------ | ---------------------- |
| 记录内容 | 统计元数据  | 推理链    | 会话快照   | 意图+决策+影响关系             |
| 服务对象 | 人类     | 人类+AI  | 人类     | **AI 优先**              |
| 索引能力 | 无      | 关键词搜索  | 检查点列表  | **分层索引+渐进式披露**         |
| 影响分析 | 无      | 无      | 无      | **影响点图谱**              |
| 分发方式 | CLI 工具 | CLI 工具 | CLI 工具 | **AI 原生 Skill/Plugin** |


核心差异可以用一句话概括：**Oobo/g4a/Entire 是"为人类记录 AI 做了什么"的工具；Vibe Inspector 是"让 AI 自己知道项目经历了什么"的系统。**

---

## 2. 核心概念

### 2.1 双轨制

Vibe Inspector 采用双轨制架构，两轨各有明确职责，在关键节点交汇。

**第一轨：Git 增强轨**

Git 是天然的代码监察者，但它的 commit message 依赖书写者的表达能力。在 AI 驱动编码的背景下，AI 书写的 commit 应当结合当时的对话上下文，生成准确的代码改动记录。

第一轨的职责：

- 在 AI 产生 commit 时，自动提取当前对话中的意图、约束、决策，融入 commit 元数据
- 分析 commit 的 diff，结合历史记录构建影响点图谱
- 为未来的 AI 提供"我改了文件 X，哪些历史改动和决策与此相关"的查询能力

第一轨的数据锚定在 Git 上 -- 每条记录都有对应的 commit hash，天然具备时间线和版本追踪。

**第二轨：对话上下文轨**

AI 对话中包含大量"不体现在代码中但极其重要"的信息：被否决的方案、用户的隐含约束、技术权衡的讨论、架构决策的理由。这些信息如果随着对话窗口关闭而消失，就永远丢失了。

第二轨的职责：

- 捕获 AI 对话会话的完整上下文
- 从中提取结构化的意图摘要、决策记录、约束条件
- 构建可搜索的时间线索引，供 AI 按需读取

第二轨的数据独立于 Git -- 它记录的是对话历程而非代码变更。

**双轨交汇点**

两轨通过以下机制桥接：

- **commit hash ↔ session ID 映射**：每个增强型 commit 记录产生它的对话会话 ID；每个会话摘要记录它产生的 commit hash 列表。
- **时间线对齐**：两轨共享统一的时间戳，支持"某个时间点前后发生了什么"的联合查询。
- **影响点交叉引用**：第一轨的影响点图谱可以引用第二轨的对话记录作为"为什么"的证据。

### 2.2 索引优先与渐进式披露

AI 的上下文窗口虽然在增长，但永远无法一次性装载一个项目数月或数年的完整开发历史。因此 Vibe Inspector 采用**索引优先**的设计原则：

**三层索引结构**

```
第一层: 时间线概览 (Timeline Overview)
  ├── 按时间段聚合的摘要（如"2026年3月：完成用户认证模块重构"）
  ├── 关键里程碑标记
  └── 体积极小，可以一次性提供给 AI

第二层: 主题索引 (Topic Index)
  ├── 按模块/文件/功能域组织的决策和变更索引
  ├── 每条索引包含：时间、涉及文件、一句话摘要、详情指针
  └── AI 根据当前任务选择性加载相关主题

第三层: 完整记录 (Full Records)
  ├── 增强型 commit 的完整元数据
  ├── 对话会话的完整摘要和意图提取结果
  └── AI 按需逐条读取
```

**披露协议**

1. AI 开始新任务时，Inspector 自动提供第一层（时间线概览），消耗极少的上下文。
2. AI 根据当前任务判断需要了解哪些主题，请求第二层的特定索引。
3. AI 根据索引中的条目，按需读取第三层的完整记录。

这种设计确保了：即使项目有数千次 commit 和数百次对话，AI 也能在有限的上下文窗口内高效获取所需的历史信息。

### 2.3 影响点图谱

影响点图谱是 Vibe Inspector 独有的核心能力。它回答的核心问题是：**"我要改这段代码，历史上有哪些决策和变更与它相关，我需要注意什么？"**

**图谱的构建**

影响点图谱基于以下信息源构建：

- **代码共变（Co-change）**：历史上经常一起修改的文件/函数，暗示它们之间存在隐含依赖。
- **对话关联**：在同一次对话中讨论过的多个代码位置，暗示它们之间存在语义关联。
- **显式约束**：对话中明确提到的"A 和 B 必须保持一致"、"改了 X 别忘了更新 Y"等约束。
- **失败记忆**：历史上被否决的方案、失败的尝试，及其失败原因。

**图谱的查询**

当 AI 准备修改文件 `src/auth/login.ts` 时，Inspector 返回：

```
影响点分析: src/auth/login.ts
├── 共变文件:
│   ├── src/auth/session.ts (87% 共变率, 最近 12 次 commit 中 10 次一起修改)
│   └── src/middleware/auth-guard.ts (65% 共变率)
├── 相关决策:
│   ├── [2026-02-15] "登录逻辑不能依赖 cookie，必须用 header token" (session: abc123)
│   └── [2026-03-01] "OAuth 流程改为 PKCE，旧的 implicit flow 已废弃" (session: def456)
├── 失败记忆:
│   └── [2026-01-20] "尝试用 JWT 无状态验证，因刷新 token 竞态问题回退到 Redis session" (session: ghi789)
└── 约束:
    └── "login.ts 的错误响应格式必须与 register.ts 保持一致" (来源: session: jkl012)
```

### 2.4 会话意图提取

从原始 AI 对话中提取结构化信息是第二轨的核心处理步骤。提取的目标不是保存对话原文，而是提炼出以下结构化字段：

**意图提取模型**

```yaml
session_id: "uuid"
timestamp: "2026-03-15T14:30:00Z"
duration_minutes: 45
intent:
  summary: "重构用户认证模块，从 JWT 无状态方案迁移到 Redis session 方案"
  motivation: "JWT 刷新 token 在并发请求下存在竞态条件"
decisions:
  - decision: "采用 Redis session 替代 JWT"
    alternatives_considered:
      - "JWT + 滑动窗口刷新"
      - "JWT + token 版本号"
    rejection_reasons:
      - "滑动窗口无法解决并发竞态"
      - "版本号方案引入额外的数据库查询，违背无状态初衷"
  - decision: "session 过期时间设为 24 小时"
    rationale: "平衡安全性和用户体验"
constraints_discovered:
  - "登录错误响应格式必须与注册接口保持一致（前端统一处理）"
  - "Redis 连接池大小不能超过 50（运维要求）"
files_touched:
  - path: "src/auth/login.ts"
    change_type: "major_refactor"
  - path: "src/auth/session.ts"
    change_type: "new_file"
  - path: "src/middleware/auth-guard.ts"
    change_type: "minor_update"
commits_produced:
  - "a1b2c3d"
  - "e4f5g6h"
```

---

## 3. 数据模型

### 3.1 第一轨存储：增强型 Commit 元数据

增强型 commit 元数据通过 **Git Trailers + Sidecar 文件** 的混合方案存储。

**Git Trailers（轻量元数据）**

直接嵌入 commit message，利用 Git 原生的 trailer 机制：

```
refactor: 将用户认证从 JWT 迁移到 Redis session

Redis session 方案解决了 JWT 刷新 token 在并发请求下的竞态问题。
保留了 PKCE OAuth 流程，仅替换 token 验证层。

Inspector-Session: abc123-def456
Inspector-Intent: auth-jwt-to-redis-migration
Inspector-Impact: src/auth/session.ts, src/middleware/auth-guard.ts
Inspector-Constraint: login-register-error-format-consistency
```

Trailers 的优势：

- 随 Git 历史永久保存，不可能与 commit 脱节
- `git log --format` 可以直接查询
- 不增加额外的存储依赖

**Sidecar 文件（详细元数据）**

存储在 `.inspector/commits/` 目录中，以 commit hash 命名：

```
.inspector/
├── commits/
│   ├── a1b2c3d.json      # 单次 commit 的详细元数据
│   └── e4f5g6h.json
├── index/                 # 索引文件（见 3.2）
└── config.json            # 配置
```

单条 commit 元数据文件结构：

```json
{
  "commit_hash": "a1b2c3d",
  "timestamp": "2026-03-15T14:45:00Z",
  "session_id": "abc123-def456",
  "intent": {
    "summary": "将用户认证从 JWT 迁移到 Redis session",
    "motivation": "JWT 刷新 token 并发竞态问题",
    "category": "refactor"
  },
  "impact": {
    "files_changed": ["src/auth/login.ts", "src/auth/session.ts"],
    "cochange_candidates": ["src/middleware/auth-guard.ts"],
    "constraints_applied": ["login-register-error-format-consistency"]
  },
  "context_refs": {
    "decisions": ["decision:auth-jwt-to-redis"],
    "related_commits": ["prev:x9y8z7w", "related:m3n4o5p"],
    "failed_attempts": ["attempt:jwt-sliding-window"]
  }
}
```

**为什么选择 Trailers + Sidecar 而非纯 Git Notes**

Git Notes 看似是完美的选择（附加在 commit 上的独立存储），但存在实际问题：

- Notes 不随 `git clone` 默认同步，需要额外配置 `git fetch origin refs/notes/*:refs/notes/`*
- Notes 的合并策略复杂，多人协作时容易冲突
- Notes 不支持结构化数据的高效查询

Trailers 保证核心元数据永远跟随 commit；Sidecar 文件提供详细数据且可以正常参与 `.gitignore` 管理或独立版本控制。

### 3.2 第二轨存储：会话索引结构

第二轨的数据存储在 `.inspector/sessions/` 目录中：

```
.inspector/
├── sessions/
│   ├── abc123-def456.json     # 单次会话的意图提取结果
│   └── ghi789-jkl012.json
├── index/
│   ├── timeline.json          # 第一层：时间线概览
│   ├── topics/
│   │   ├── auth.json          # 第二层：按主题的索引
│   │   ├── database.json
│   │   └── api.json
│   └── impact-graph.json      # 影响点图谱
├── commits/                   # 第一轨数据（见 3.1）
└── config.json
```

**时间线索引 (timeline.json)**

第一层索引，体积极小（目标 < 2KB），供 AI 在每次会话开始时加载：

```json
{
  "project": "my-app",
  "generated_at": "2026-03-26T10:00:00Z",
  "total_sessions": 47,
  "total_commits": 156,
  "timeline": [
    {
      "period": "2026-01",
      "summary": "项目初始化，搭建基础架构（Express + TypeScript + Prisma）",
      "key_decisions": 3,
      "commits": 28,
      "topics": ["infrastructure", "database"]
    },
    {
      "period": "2026-02",
      "summary": "用户认证模块开发，从 JWT 迁移到 Redis session",
      "key_decisions": 7,
      "commits": 45,
      "topics": ["auth", "database", "api"]
    },
    {
      "period": "2026-03",
      "summary": "API 重构为 RESTful 规范，新增权限管理",
      "key_decisions": 5,
      "commits": 33,
      "topics": ["api", "auth", "testing"]
    }
  ],
  "active_constraints": [
    "登录/注册错误响应格式必须一致",
    "Redis 连接池上限 50",
    "所有 API 必须经过 auth-guard 中间件"
  ]
}
```

**主题索引 (topics/*.json)**

第二层索引，按功能域组织：

```json
{
  "topic": "auth",
  "description": "用户认证与授权相关的所有决策和变更",
  "entries": [
    {
      "id": "entry-001",
      "timestamp": "2026-01-20T09:00:00Z",
      "type": "failed_attempt",
      "summary": "尝试 JWT 无状态验证方案，因刷新 token 竞态问题放弃",
      "session_id": "ghi789-jkl012",
      "commits": [],
      "files": ["src/auth/jwt-handler.ts"],
      "detail_ref": "sessions/ghi789-jkl012.json"
    },
    {
      "id": "entry-002",
      "timestamp": "2026-02-15T14:30:00Z",
      "type": "decision",
      "summary": "确定采用 Redis session 方案替代 JWT",
      "session_id": "abc123-def456",
      "commits": ["a1b2c3d", "e4f5g6h"],
      "files": ["src/auth/login.ts", "src/auth/session.ts"],
      "detail_ref": "sessions/abc123-def456.json"
    }
  ]
}
```

### 3.3 桥接映射

commit hash 与 session ID 的双向映射存储在各自的记录中：

- commit 元数据中有 `session_id` 字段
- session 记录中有 `commits_produced` 字段

此外，`.inspector/index/bridge.json` 提供一个轻量级的快速查找表：

```json
{
  "commit_to_sessions": {
    "a1b2c3d": ["abc123-def456"],
    "e4f5g6h": ["abc123-def456"]
  },
  "session_to_commits": {
    "abc123-def456": ["a1b2c3d", "e4f5g6h"],
    "ghi789-jkl012": []
  }
}
```

### 3.4 影响点图谱

影响点图谱存储在 `.inspector/index/impact-graph.json` 中：

```json
{
  "generated_at": "2026-03-26T10:00:00Z",
  "nodes": {
    "src/auth/login.ts": {
      "last_modified": "2026-03-15T14:45:00Z",
      "total_changes": 12,
      "cochange": {
        "src/auth/session.ts": { "count": 10, "rate": 0.87 },
        "src/middleware/auth-guard.ts": { "count": 8, "rate": 0.65 }
      },
      "constraints": ["login-register-error-format-consistency"],
      "decisions": ["decision:auth-jwt-to-redis"],
      "failed_attempts": ["attempt:jwt-sliding-window"]
    }
  },
  "constraints": {
    "login-register-error-format-consistency": {
      "description": "login.ts 和 register.ts 的错误响应格式必须保持一致",
      "source_session": "jkl012-mno345",
      "affected_files": ["src/auth/login.ts", "src/auth/register.ts"]
    }
  }
}
```

---

## 4. 架构设计

### 4.1 系统分层

```
┌─────────────────────────────────────────────────────────────┐
│                        服务层 (Serve)                        │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐  │
│  │ SKILL.md     │  │ CLI 工具      │  │ MCP Server        │  │
│  │ (Plugin接口) │  │ (人类接口)    │  │ (工具调用接口)    │  │
│  └──────────────┘  └──────────────┘  └───────────────────┘  │
├─────────────────────────────────────────────────────────────┤
│                        查询层 (Query)                        │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐  │
│  │ 时间线查询    │  │ 主题查询      │  │ 影响点查询         │  │
│  └──────────────┘  └──────────────┘  └───────────────────┘  │
├─────────────────────────────────────────────────────────────┤
│                        存储层 (Store)                        │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐  │
│  │ Git Trailers │  │ Sidecar JSON │  │ 索引文件           │  │
│  │ (commit内嵌) │  │ (.inspector/)│  │ (.inspector/index/)│  │
│  └──────────────┘  └──────────────┘  └───────────────────┘  │
├─────────────────────────────────────────────────────────────┤
│                        处理层 (Process)                      │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐  │
│  │ Commit       │  │ 意图提取器    │  │ 影响分析器         │  │
│  │ 增强器       │  │ (LLM)        │  │ (共变计算+LLM)    │  │
│  └──────────────┘  └──────────────┘  └───────────────────┘  │
├─────────────────────────────────────────────────────────────┤
│                        捕获层 (Capture)                      │
│  ┌──────────────┐  ┌──────────────────────────────────────┐ │
│  │ Git Hook     │  │ 会话监听器                            │ │
│  │ (post-commit)│  │ (对话结束时触发/手动触发)              │ │
│  └──────────────┘  └──────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

### 4.2 捕获层

**Git Hook (post-commit)**

在每次 `git commit` 后自动触发：

1. 读取新 commit 的 diff 和 message
2. 检查当前是否有活跃的 AI 会话上下文（通过环境变量或本地状态文件）
3. 如果有活跃上下文，调用 Commit 增强器
4. 如果没有活跃上下文，仅基于 diff 和 message 生成基本元数据

实现方式：Git hook 脚本安装在 `.git/hooks/post-commit`，由 `inspector init` 命令自动配置。

**会话监听器**

会话监听器的触发时机有两种模式：

- **自动模式**：监听 AI 编码工具（Claude Code / Cursor 等）的会话结束事件。具体机制取决于平台 -- 例如 Claude Code 的 hook 系统、Cursor 的 plugin hook。
- **手动模式**：用户通过命令或 Skill 指令触发 `inspector capture`，手动保存当前对话上下文。

会话监听器将原始对话传递给意图提取器。

### 4.3 处理层

**Commit 增强器**

输入：commit diff + commit message + 当前对话上下文（如果有）
输出：增强型 commit 元数据（Trailers + Sidecar JSON）

处理流程：

1. 解析 diff，提取变更的文件列表和变更类型（新增/修改/删除/重构）
2. 如果有对话上下文，用 LLM 从对话中提取与本次 commit 相关的意图、决策和约束
3. 生成 Trailers（用 `git commit --amend` 追加，或在 commit 前通过 `prepare-commit-msg` hook 注入）
4. 生成 Sidecar JSON 文件
5. 更新影响点图谱的共变数据

**意图提取器**

输入：AI 对话会话的完整文本
输出：结构化的 session 元数据（见 2.4 节的意图提取模型）

处理流程：

1. 用 LLM 分析对话文本，提取意图、决策、约束、涉及文件
2. 生成 session JSON 文件
3. 更新时间线索引和主题索引

LLM 调用策略：意图提取使用项目中已配置的 LLM（尊重用户的 API key 和模型选择），不引入额外的模型依赖。如果用户未配置 LLM，则降级为基于模板的简单提取（仅提取文件列表和时间信息）。

**影响分析器**

输入：新的 commit 元数据 + 现有影响点图谱
输出：更新后的影响点图谱

处理流程：

1. 计算文件共变关系（历史上一起修改的文件对及其频率）
2. 从 session 记录中提取显式约束和关联
3. 合并到影响点图谱
4. 重建受影响的主题索引

影响分析器在每次 commit 后增量更新，不需要全量重建。

### 4.4 查询层

查询层提供三种查询模式，对应三层索引结构：

**时间线查询**

输入：无参数（或指定时间范围）
输出：timeline.json 的内容（或指定范围的子集）
用途：AI 会话开始时获取项目全貌

**主题查询**

输入：主题名称（如 "auth"）或文件路径（如 "src/auth/login.ts"）
输出：相关主题索引的条目列表
用途：AI 确定当前任务涉及哪些领域后，深入了解该领域的历史

**影响点查询**

输入：文件路径或文件路径列表
输出：影响点分析结果（共变文件、相关决策、失败记忆、约束）
用途：AI 准备修改代码前，了解潜在的牵连关系

### 4.5 服务层

服务层提供三种接口，分别面向不同的消费者：

**SKILL.md 接口（AI Plugin）**

通过 Claude Plugin / Cursor Plugin 的 Skill 机制，将查询能力暴露给 AI。详见第 6 章。

**CLI 工具（人类）**

提供命令行工具供开发者直接使用：

```bash
inspector init                          # 初始化项目
inspector status                        # 查看监察状态
inspector timeline                      # 查看时间线概览
inspector topic <name>                  # 查看特定主题索引
inspector impact <file>                 # 查看文件影响分析
inspector capture                       # 手动捕获当前会话
inspector rebuild                       # 重建索引
```

**MCP Server（工具调用）**

作为 MCP (Model Context Protocol) Server 运行，暴露标准化的工具接口，支持任何 MCP 兼容的 AI Agent 调用：

```
工具: inspector_timeline     → 返回时间线概览
工具: inspector_topic        → 返回主题索引
工具: inspector_impact       → 返回影响分析
工具: inspector_detail       → 返回完整记录
工具: inspector_capture      → 捕获会话上下文
```

MCP Server 模式使 Vibe Inspector 不局限于特定的 AI 编码工具，任何支持 MCP 的 Agent 都可以接入。

---

## 5. AI 交互协议

### 5.1 Skill 触发机制

Inspector Skill 应在以下场景自动触发（或被 AI 主动调用）：

**会话开始时 -- 自动注入上下文**

通过 SessionStart hook，Inspector 自动向 AI 注入时间线概览和活跃约束列表。这消耗极少的上下文（< 2KB），但让 AI 立即获得项目的宏观视图。

```
[Inspector 自动注入]
项目 my-app 的开发历程概览:
- 2026-01: 项目初始化 (Express + TS + Prisma), 3个关键决策
- 2026-02: 用户认证模块, 从 JWT 迁移到 Redis session, 7个关键决策
- 2026-03: API 重构 + 权限管理, 5个关键决策
活跃约束: 登录/注册错误格式一致 | Redis连接池≤50 | 所有API需auth-guard
→ 使用 inspector_topic 或 inspector_impact 获取详情
```

**修改代码前 -- AI 主动查询**

当 AI 准备修改某个文件时，应主动调用 `inspector_impact` 查询影响点。这一行为通过 Skill 中的指导性规则实现（非强制 hard gate，而是强烈建议）。

**做出关键决策时 -- AI 主动查询**

当 AI 面临技术方案选择时（如"用 Redis 还是 Memcached"），应查询相关主题索引，检查是否有历史决策或失败记忆。

**会话结束时 -- 自动捕获**

通过 SessionEnd hook 或 AI 主动调用 `inspector_capture`，将当前会话的上下文保存为结构化记录。

### 5.2 索引查询流程

以一个典型的 AI 编码场景为例：

```
用户: "给登录接口添加频率限制"

AI 内部流程:
1. [自动] Inspector 已在会话开始时注入时间线概览
2. [主动查询] AI 调用 inspector_topic("auth") → 获得认证相关的历史索引
3. [主动查询] AI 调用 inspector_impact("src/auth/login.ts") → 获得影响分析:
   - 共变文件: session.ts, auth-guard.ts
   - 约束: 错误格式需与 register.ts 一致
   - 失败记忆: JWT 方案因竞态问题被放弃
4. [按需读取] AI 发现 "JWT 竞态问题" 可能与频率限制相关，调用
   inspector_detail("sessions/ghi789-jkl012.json") → 获得完整的会话记录
5. AI 综合以上信息，做出决策:
   - 频率限制放在 auth-guard 中间件层（因为历史上所有认证逻辑都经过 auth-guard）
   - 使用 Redis 的 INCR + EXPIRE 实现（因为项目已经在用 Redis session）
   - 频率限制的错误响应格式与登录/注册保持一致（遵循历史约束）
6. [会话结束] Inspector 自动捕获本次会话，提取:
   - 意图: 为登录接口添加频率限制
   - 决策: 在 auth-guard 中间件层用 Redis INCR 实现
   - 新约束: 频率限制配置应与环境变量统一管理
```

### 5.3 影响点查询协议

影响点查询返回的数据格式经过专门设计，适合 AI 消费：

```yaml
query: "src/auth/login.ts"
risk_level: "medium"
summary: "该文件有2个强关联文件、1个活跃约束、1条失败记忆需要注意"

cochange_files:
  high:
    - file: "src/auth/session.ts"
      rate: 0.87
      reason: "session 管理与登录逻辑紧耦合"
  medium:
    - file: "src/middleware/auth-guard.ts"
      rate: 0.65
      reason: "认证守卫依赖登录状态"

active_constraints:
  - id: "login-register-error-format-consistency"
    description: "错误响应格式必须与 register.ts 一致"
    source: "session:jkl012-mno345 @ 2026-02-20"

failed_attempts:
  - id: "jwt-sliding-window"
    summary: "JWT 滑动窗口刷新方案，因并发竞态被否决"
    lesson: "避免依赖客户端时钟或无状态 token 刷新的方案"
    source: "session:ghi789-jkl012 @ 2026-01-20"

recent_decisions:
  - summary: "OAuth 改为 PKCE 流程"
    date: "2026-03-01"
    detail_ref: "sessions/def456-xxx.json"
```

`risk_level` 基于规则计算：有高共变率文件为 medium，有活跃约束为 medium，有失败记忆且与当前修改类型相关为 high。

---

## 6. Plugin 分发架构

### 6.1 目录结构

遵循 superpowers 的文件即技能模式，Vibe Inspector 的 Plugin 结构如下：

```
vibe-inspector/
├── .claude-plugin/
│   ├── plugin.json              # Claude Code 插件清单
│   └── marketplace.json         # 市场描述
├── .cursor-plugin/
│   └── plugin.json              # Cursor 插件清单
├── hooks/
│   ├── hooks.json               # Claude Code hook 配置
│   ├── hooks-cursor.json        # Cursor hook 配置
│   ├── session-start            # 会话开始 hook（注入时间线）
│   └── session-end              # 会话结束 hook（触发捕获）
├── skills/
│   ├── inspector-awareness/
│   │   └── SKILL.md             # 监察感知（自动加载，定义何时查询）
│   ├── inspector-commit/
│   │   └── SKILL.md             # 增强型 commit 生成
│   ├── inspector-query/
│   │   └── SKILL.md             # 历史上下文查询
│   └── inspector-impact/
│       └── SKILL.md             # 影响点分析
├── commands/
│   ├── inspect.md               # /inspect 斜杠命令
│   └── inspector-status.md      # /inspector-status 斜杠命令
├── lib/
│   ├── capture.js               # 捕获层实现
│   ├── process.js               # 处理层实现（意图提取、commit增强）
│   ├── query.js                 # 查询层实现
│   ├── impact.js                # 影响分析器
│   └── git-query.js             # 从 Git / 会话按需聚合查询（实现演进后）
├── package.json
├── README.md
├── LICENSE
└── CHANGELOG.md
```

### 6.2 Plugin 清单

**.claude-plugin/plugin.json**

```json
{
  "name": "vibe-inspector",
  "description": "双轨制 AI 代码监察员 -- 让 AI 拥有可溯源的工程记忆",
  "version": "0.1.0",
  "author": {
    "name": "Vibe Inspector Team"
  },
  "homepage": "https://github.com/vibe-inspector/vibe-inspector",
  "repository": "https://github.com/vibe-inspector/vibe-inspector",
  "license": "MIT",
  "keywords": [
    "inspector", "git", "traceability", "context",
    "impact-analysis", "memory", "ai-coding"
  ]
}
```

**.cursor-plugin/plugin.json**

```json
{
  "name": "vibe-inspector",
  "displayName": "Vibe Inspector",
  "description": "双轨制 AI 代码监察员 -- 让 AI 拥有可溯源的工程记忆",
  "version": "0.1.0",
  "skills": "./skills/",
  "commands": "./commands/",
  "hooks": "./hooks/hooks-cursor.json"
}
```

### 6.3 Hook 配置

**hooks/hooks.json (Claude Code)**

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|clear|compact",
        "hooks": [
          {
            "type": "command",
            "command": "\"${CLAUDE_PLUGIN_ROOT}/hooks/session-start\"",
            "async": false
          }
        ]
      }
    ]
  }
}
```

`session-start` hook 的职责：

1. 检查当前目录是否是已初始化的 Inspector 项目（`.inspector/` 存在）
2. 如果是，读取 `timeline.json` 并输出为上下文注入
3. 如果不是，静默退出

### 6.4 Skill 定义

**skills/inspector-awareness/SKILL.md**

```yaml
---
name: inspector-awareness
description: "会话开始时自动加载。定义 AI 何时应查询 Inspector，建立代码修改前检查影响点的习惯。"
---
```

此 Skill 是核心调度器，指导 AI 在以下时机调用其他 Inspector Skill：

- 准备修改文件时 → 调用 inspector-impact
- 面临技术决策时 → 调用 inspector-query
- 生成 commit 时 → 调用 inspector-commit
- 会话结束时 → 触发上下文捕获

**skills/inspector-commit/SKILL.md**

```yaml
---
name: inspector-commit
description: "生成 AI commit 时使用。结合当前对话上下文生成增强型 commit message，附加 Inspector trailers 和 sidecar 元数据。"
---
```

此 Skill 在 AI 准备执行 `git commit` 时触发，指导 AI：

1. 回顾当前对话中与本次 commit 相关的意图和决策
2. 生成包含 Inspector trailers 的 commit message
3. 创建 sidecar JSON 元数据文件
4. 更新桥接映射

**skills/inspector-query/SKILL.md**

```yaml
---
name: inspector-query
description: "需要了解项目历史决策和上下文时使用。提供时间线查询和主题查询能力，支持渐进式深入。"
---
```

此 Skill 指导 AI 如何高效地利用 Inspector 的索引系统：

1. 先查看时间线概览（如果尚未注入）
2. 根据当前任务确定相关主题
3. 加载主题索引
4. 按需读取完整记录

**skills/inspector-impact/SKILL.md**

```yaml
---
name: inspector-impact
description: "修改代码前使用。分析目标文件的影响点图谱，返回共变文件、历史约束和失败记忆，防止遗漏牵连点。"
---
```

此 Skill 是影响点分析的前端，指导 AI：

1. 在修改文件前调用影响分析
2. 审视返回的共变文件、约束和失败记忆
3. 将影响分析结果纳入修改计划

### 6.5 安装与初始化

**安装方式**

```bash
# Claude Code
/plugin install vibe-inspector

# Cursor
# 通过 Cursor 插件市场安装
```

**项目初始化**

安装 Plugin 后，在项目目录中执行初始化：

```bash
inspector init
```

此命令将：

1. 创建 `.inspector/` 目录及其子目录结构
2. 安装 Git hooks（`post-commit`）
3. 生成初始的 `config.json`
4. 如果项目已有 Git 历史，可选择执行 `inspector rebuild` 从历史 commit 中回溯构建元数据

---

## 7. 实现路线图

### Phase 0: 设计文档（当前阶段）

- 完成架构设计文档（本文档）
- 确定技术栈选择（Node.js/TypeScript，适配 Plugin 生态）
- 建立项目仓库和基础结构

### Phase 1: 第一轨 MVP -- Git 增强

**目标**：实现 commit 增强的最小可用版本。

**范围**：

- `inspector init` 命令：创建 `.inspector/` 目录，安装 Git hook
- `post-commit` hook：在 commit 后调用 Commit 增强器
- Commit 增强器（基础版）：基于 diff + message 生成 sidecar JSON，不依赖对话上下文
- `inspector-commit` Skill：指导 AI 生成包含 Trailers 的 commit message
- CLI：`inspector timeline` 和 `inspector status`

**不包含**：对话上下文捕获、影响分析、LLM 意图提取。

### Phase 2: 第二轨 MVP -- 会话索引

**目标**：实现对话上下文的捕获和索引。

**范围**：

- 会话监听器：通过 Hook 机制在会话结束时触发
- 意图提取器（LLM 版）：从对话文本中提取结构化意图
- Session 存储：`.inspector/sessions/` 目录中的 JSON 文件
- 三层索引构建：timeline.json、topics/*.json
- `inspector-query` Skill：指导 AI 查询历史上下文
- `session-start` hook：会话开始时注入时间线概览

**不包含**：影响点图谱、共变分析。

### Phase 3: 双轨桥接 + 影响点分析

**目标**：连通两轨数据，实现影响点图谱。

**范围**：

- 桥接映射：commit hash ↔ session ID 的双向索引
- 共变分析器：基于 Git 历史计算文件共变关系
- 影响点图谱构建和增量更新
- `inspector-impact` Skill：影响点查询能力
- `inspector-awareness` Skill：自动调度，建立修改前查询的习惯
- Commit 增强器（完整版）：结合对话上下文的 LLM 增强

### Phase 4: Plugin 打包分发

**目标**：完成 Plugin 化，进入 Claude 官方市场。

**范围**：

- 完整的 `.claude-plugin/`、`.cursor-plugin/` 配置
- Hook 脚本跨平台兼容（macOS/Linux/Windows）
- MCP Server 模式（供非 Plugin 环境使用）
- 文档、CHANGELOG、测试
- 提交到 Claude Plugins 官方市场

### 未来展望

- **团队协作**：Inspector 数据通过 Git 同步，支持团队成员之间共享项目的开发历程
- **跨项目记忆**：类似 Oobo 的 Developer Memory，在本地维护跨项目的个人开发知识库
- **智能预警**：当 AI 的修改与历史约束冲突时，主动发出预警而非等待查询
- **可视化仪表盘**：为人类开发者提供项目开发历程的可视化界面

---

## 附录 A: 技术选型建议


| 组件     | 建议技术                        | 理由                                                  |
| ------ | --------------------------- | --------------------------------------------------- |
| 核心语言   | TypeScript (Node.js)        | 与 Claude Plugin/Cursor Plugin 生态一致，superpowers 即此方案 |
| CLI 框架 | Commander.js 或 yargs        | 轻量、成熟                                               |
| LLM 调用 | AI SDK (Vercel) 或直接 HTTP    | 支持多模型切换                                             |
| 存储     | JSON 文件 (.inspector/)       | 零依赖，随 Git 同步                                        |
| Git 操作 | simple-git 或 isomorphic-git | Node.js 中的 Git 操作库                                  |
| 索引查询   | 内存加载 JSON + 简单过滤            | 索引文件体积小，不需要数据库                                      |


## 附录 B: 名词表


| 术语            | 定义                               |
| ------------- | -------------------------------- |
| Inspector     | Vibe Inspector 的简称               |
| 第一轨 / Git 增强轨 | 基于 Git commit 的增强元数据记录系统         |
| 第二轨 / 对话上下文轨  | 基于 AI 对话会话的信息记录和索引系统             |
| Sidecar 文件    | 与 commit 对应的详细 JSON 元数据文件        |
| 影响点图谱         | 记录文件间共变关系、约束和历史决策的关联图            |
| 渐进式披露         | 先提供索引摘要，AI 按需深入读取完整记录的策略         |
| 桥接映射          | commit hash 与 session ID 之间的双向关联 |
| 意图提取          | 从 AI 对话原文中提炼结构化的意图/决策/约束         |


