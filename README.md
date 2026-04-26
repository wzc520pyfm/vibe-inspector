# Vibe Inspector

**English** | [简体中文](README.zh-CN.md)

> Dual-track AI code inspector — give AI traceable engineering memory.

Vibe Inspector is an AI-native code inspection system. It is not another tool that merely logs what the AI did; it is a system that **helps the AI understand what the project has been through**.

## Why Vibe Inspector

AI-assisted coding has a structural problem: **every new conversation starts from zero**. The model does not remember why something was written a certain way, which alternatives were rejected, or which files must change together. The result is repeated mistakes and edits that conflict with past decisions.

Vibe Inspector addresses this with a dual-track index:

- **Track 1 · Git enrichment**: each commit records not only *what* changed, but structured *why* metadata.
- **Track 2 · Conversation context**: capture intent, decisions, and constraints from AI sessions into a searchable timeline.
- **Impact graph**: before changing code, surface which files historically co-change, what constraints apply, and what failed before.

## Installation

### Option 1: One-command install (recommended — Claude / Cursor / Codex)

```bash
npx vibe-inspector install
```

The installer will:

- Detect installed AI platforms (Claude Code, Claude Desktop, Cursor, Codex CLI)
- Write the `vibe-inspector` MCP entry for each detected platform
- Initialize `.inspector/` in the current project and install the Git post-commit hook

Options:

```bash
npx vibe-inspector install --only claude-code,cursor
npx vibe-inspector install --skip-project
```

### Option 2: Claude Code plugin

In Claude Code:

```bash
/plugin marketplace add wzc520pyfm/vibe-inspector
/plugin install vibe-inspector@vibe-inspector-plugins
```

You get four Skills, two slash commands, a SessionStart hook, and an MCP server with five tools.

### Option 3: MCP server (Cursor / Claude Desktop / Codex)

Configure MCP in your tool; `npx` downloads and runs the server.

**Cursor** (Settings → MCP):

```json
{
  "vibe-inspector": {
    "command": "npx",
    "args": ["-y", "vibe-inspector", "--mcp"]
  }
}
```

**Claude Desktop** (e.g. macOS `~/Library/Application Support/Claude/claude_desktop_config.json`, Windows `%APPDATA%\Claude\claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "vibe-inspector": {
      "command": "npx",
      "args": ["-y", "vibe-inspector", "--mcp"]
    }
  }
}
```

No project path is required in config; Inspector uses the current workspace. Tools exposed: `inspector_timeline`, `inspector_topic`, `inspector_impact`, `inspector_detail`, `inspector_capture`.

**Codex CLI** (`~/.codex/config.toml`):

```toml
[mcp_servers.vibe-inspector]
command = "npx"
args = ["-y", "vibe-inspector", "--mcp"]
enabled = true
```

### Option 4: Global npm install

```bash
npm install -g vibe-inspector
```

Then use the `inspector` CLI in any project.

### Option 5: From source

```bash
git clone https://github.com/wzc520pyfm/vibe-inspector.git
cd vibe-inspector
npm install && npm run build
npm link
```

## Quick start

> All commands below use `npx vibe-inspector` so they work without a global install.
> If you prefer a shorter alias, run `npm install -g vibe-inspector` first, then use `inspector` directly.

### 1. Initialize the project

```bash
cd your-project
npx vibe-inspector init
```

Creates `.inspector/` and installs the Git post-commit hook.
(This step is not needed if you already ran `npx vibe-inspector install` in the project.)

### 2. Backfill history

```bash
npx vibe-inspector rebuild
```

Rebuilds commit metadata, impact graph, and indexes from Git history.

### 3. Day-to-day

After each `git commit`, the post-commit hook runs `inspector enrich` automatically.

### 4. Inspect data

```bash
npx vibe-inspector status
npx vibe-inspector timeline
npx vibe-inspector timeline --ai
npx vibe-inspector topic <name>
npx vibe-inspector impact <file>
npx vibe-inspector capture -s "summary"
```

## AI Skills

When installed as a plugin, four Skills guide the model:


| Skill                 | When          | Purpose                              |
| --------------------- | ------------- | ------------------------------------ |
| `inspector-awareness` | Session start | When to query Inspector              |
| `inspector-commit`    | Commits       | Enriched messages + trailers         |
| `inspector-query`     | Need history  | Timeline / topics, progressive depth |
| `inspector-impact`    | Before edits  | Impact analysis                      |


## MCP tools


| Tool                 | Purpose                       |
| -------------------- | ----------------------------- |
| `inspector_timeline` | Timeline overview             |
| `inspector_topic`    | Topic / decision index        |
| `inspector_impact`   | File impact analysis          |
| `inspector_detail`   | Full session or commit record |
| `inspector_capture`  | Capture session context       |


## Data layout

All data lives under `.inspector/` in the repo (committing it is recommended for team sharing):

```
.inspector/
├── config.json
├── commits/
├── sessions/
└── index/
    ├── timeline.json
    ├── topics/
    ├── impact-graph.json
    └── bridge.json
```

## Compared to other tools


| Aspect           | Oobo           | g4a              | Entire            | Vibe Inspector                             |
| ---------------- | -------------- | ---------------- | ----------------- | ------------------------------------------ |
| What is stored   | Stats metadata | Reasoning chains | Session snapshots | Intent + decisions + relationships         |
| Primary audience | Humans         | Humans + AI      | Humans            | **AI-first**                               |
| Indexing         | None           | Keyword search   | Checkpoint list   | **Layered index + progressive disclosure** |
| Impact analysis  | No             | No               | No                | **Impact graph**                           |
| Integration      | CLI            | CLI              | CLI               | **MCP + AI plugins**                       |


Vibe Inspector sits in layers 2–4 of the [Harness Engineering](https://harness-engineering.ai/) observability stack.

## Documentation

- Index and language notes: [docs/README.md](docs/README.md)
- Architecture (Chinese): [docs/design/vibe-inspector-architecture.md](docs/design/vibe-inspector-architecture.md)

## Contributing

PRs and issues welcome.

```bash
git clone https://github.com/wzc520pyfm/vibe-inspector.git
cd vibe-inspector
npm install
npm run dev
```

## License

MIT