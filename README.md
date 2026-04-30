# Vibe Inspector

**English** | [简体中文](README.zh-CN.md)

> Dual-track AI code inspector — give AI traceable engineering memory.

Vibe Inspector is an AI-native code inspection system. It is not another tool that merely logs what the AI did; it is a system that **helps the AI understand what the project has been through**.

## Why Vibe Inspector

AI-assisted coding has a structural problem: **every new conversation starts from zero**. The model does not remember why something was written a certain way, which alternatives were rejected, or which files must change together. The result is repeated mistakes and edits that conflict with past decisions.

Vibe Inspector addresses this with:

- **Git-backed answers on demand**: timeline, topic slices, and file impact are **computed from Git history** when you call MCP tools or the CLI (no pre-materialized index files to commit).
- **Conversation track**: intent, decisions, and constraints from AI sessions are stored under **`.inspector/sessions/`** (commit these JSON files if your team wants to share that memory).

## Installation

### Option 1: One-command install (recommended — Claude / Cursor / Codex)

```bash
npx vibe-inspector install
```

The installer will:

- Detect installed AI platforms (Claude Code, Claude Desktop, Cursor, Codex CLI)
- Write the `vibe-inspector` MCP entry for each detected platform

```bash
npx vibe-inspector install --only claude-code,cursor
```

**Upgraded from an older Inspector?** Releases before 0.4 wrote `inspector enrich` into `.git/hooks/post-commit`. Current `install` only updates MCP config and does **not** remove that hook, so commits may still trigger enrich. From each repo root, run once:

```bash
npx vibe-inspector uninstall-hook
```

### Option 2: Claude Code plugin

In Claude Code:

```bash
/plugin marketplace add wzc520pyfm/vibe-inspector
/plugin install vibe-inspector@vibe-inspector-plugins
```

You get four Skills, two slash commands, a SessionStart hook (runs `npx vibe-inspector timeline --ai`), and an MCP server with five tools.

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

No project path is required in config; Inspector uses the current workspace. Tools: `inspector_timeline`, `inspector_topic`, `inspector_impact`, `inspector_detail`, `inspector_capture`.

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

> Use `npx vibe-inspector <command>` without a global install, or `inspector` after `npm install -g vibe-inspector`.

No project initialization is required for read-only tools: point the MCP server at a Git repo and use the tools.

```bash
cd your-project
npx vibe-inspector status
npx vibe-inspector timeline
npx vibe-inspector timeline --ai
npx vibe-inspector topic auth
npx vibe-inspector impact src/app.ts
npx vibe-inspector capture -s "summary"
```

To persist session memory for the team, commit `.inspector/sessions/*.json` after using `capture` or `inspector_capture`.

## AI Skills

| Skill | When | Purpose |
| ----- | ---- | ------- |
| `inspector-awareness` | Session start | When to call MCP tools |
| `inspector-commit` | Commits | Good messages + Inspector trailers |
| `inspector-query` | Need history | Progressive MCP queries |
| `inspector-impact` | Before edits | Impact analysis via MCP |

## MCP tools

| Tool | Purpose |
| ---- | ------- |
| `inspector_timeline` | Timeline overview (from Git) |
| `inspector_topic` | Topic / path slice (from Git + sessions) |
| `inspector_impact` | File impact / co-change (from Git) |
| `inspector_detail` | Full session or commit (session file or Git) |
| `inspector_capture` | Save session JSON under `.inspector/sessions/` |

## Data layout

Git-derived views are **not** written to disk by default. Only optional session files live under `.inspector/`:

```
.inspector/
├── .gitignore     # ignores hook.log if present
└── sessions/      # optional team-shared AI session records (*.json)
```

## Compared to other tools

| Aspect | Oobo | g4a | Entire | Vibe Inspector |
| ------ | ---- | --- | ------ | ---------------- |
| What is stored | Stats metadata | Reasoning chains | Session snapshots | Git-derived views + optional session JSON |
| Primary audience | Humans | Humans + AI | Humans | **AI-first** |
| Indexing | None | Keyword search | Checkpoint list | **On-demand from Git + progressive MCP** |
| Impact analysis | No | No | No | **Co-change from history** |
| Integration | CLI | CLI | CLI | **MCP + AI plugins** |

Vibe Inspector sits in layers 2–4 of the [Harness Engineering](https://harness-engineering.ai/) observability stack.

## Documentation

- Index: [docs/README.md](docs/README.md)
- Architecture (Chinese, design reference; may differ from current implementation): [docs/design/vibe-inspector-architecture.md](docs/design/vibe-inspector-architecture.md)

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
