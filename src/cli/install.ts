import { access, mkdir, readFile, writeFile, chmod } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { homedir, platform } from 'node:os';
import {
  initializeInspectorDir,
  isInitialized,
} from '../lib/index.js';

type PlatformId = 'claude-code' | 'claude-desktop' | 'cursor' | 'codex';

type PlatformDetection = {
  id: PlatformId;
  name: string;
  detected: boolean;
  configPath: string;
  reason?: string;
};

type InstallOptions = {
  only?: string;
  skipProject?: boolean;
};

const MCP_ENTRY = {
  command: 'npx',
  args: ['-y', 'vibe-inspector', '--mcp'],
};

const CODEX_BLOCK = `[mcp_servers.vibe-inspector]
command = "npx"
args = ["-y", "vibe-inspector", "--mcp"]
enabled = true
`;

function hasCommand(command: string): boolean {
  try {
    if (platform() === 'win32') {
      execSync(`where ${command}`, { stdio: 'ignore' });
      return true;
    }
    execSync(`command -v ${command}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function getClaudeDesktopConfigPath(): string {
  if (platform() === 'win32') {
    const appData = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming');
    return join(appData, 'Claude', 'claude_desktop_config.json');
  }
  return join(homedir(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
}

async function detectPlatforms(): Promise<PlatformDetection[]> {
  const home = homedir();
  const claudeCodePath = join(home, '.claude.json');
  const claudeDesktopPath = getClaudeDesktopConfigPath();
  const cursorPath = join(home, '.cursor', 'mcp.json');
  const codexPath = join(home, '.codex', 'config.toml');

  const results: PlatformDetection[] = [
    {
      id: 'claude-code',
      name: 'Claude Code',
      detected: (await pathExists(claudeCodePath)) || hasCommand('claude'),
      configPath: claudeCodePath,
    },
    {
      id: 'claude-desktop',
      name: 'Claude Desktop',
      detected: await pathExists(dirname(claudeDesktopPath)),
      configPath: claudeDesktopPath,
    },
    {
      id: 'cursor',
      name: 'Cursor',
      detected: await pathExists(join(home, '.cursor')),
      configPath: cursorPath,
    },
    {
      id: 'codex',
      name: 'Codex CLI',
      detected: (await pathExists(join(home, '.codex'))) || hasCommand('codex'),
      configPath: codexPath,
    },
  ];

  return results;
}

async function upsertJsonMcpConfig(configPath: string): Promise<'created' | 'updated' | 'skipped'> {
  await mkdir(dirname(configPath), { recursive: true });

  let data: Record<string, unknown> = {};
  if (await pathExists(configPath)) {
    const raw = await readFile(configPath, 'utf-8');
    if (raw.trim().length > 0) {
      data = JSON.parse(raw) as Record<string, unknown>;
    }
  }

  const mcpServers = (data.mcpServers as Record<string, unknown> | undefined) || {};
  const existing = mcpServers['vibe-inspector'] as Record<string, unknown> | undefined;
  const alreadyConfigured =
    existing &&
    existing.command === MCP_ENTRY.command &&
    JSON.stringify(existing.args) === JSON.stringify(MCP_ENTRY.args);

  if (alreadyConfigured) {
    return 'skipped';
  }

  mcpServers['vibe-inspector'] = MCP_ENTRY;
  data.mcpServers = mcpServers;
  const existed = await pathExists(configPath);
  await writeFile(configPath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
  return existed ? 'updated' : 'created';
}

async function upsertCodexConfig(configPath: string): Promise<'created' | 'updated' | 'skipped'> {
  await mkdir(dirname(configPath), { recursive: true });

  const exists = await pathExists(configPath);
  if (!exists) {
    await writeFile(configPath, `${CODEX_BLOCK}\n`, 'utf-8');
    return 'created';
  }

  const raw = await readFile(configPath, 'utf-8');
  if (/\[mcp_servers\.vibe-inspector\]/.test(raw)) {
    return 'skipped';
  }

  const next = raw.trim().length === 0 ? `${CODEX_BLOCK}\n` : `${raw.replace(/\s*$/, '\n\n')}${CODEX_BLOCK}\n`;
  await writeFile(configPath, next, 'utf-8');
  return 'updated';
}

async function installGitHook(projectRoot: string): Promise<void> {
  const hookPath = join(projectRoot, '.git', 'hooks', 'post-commit');
  const hookContent = `#!/bin/sh
# Vibe Inspector post-commit hook
# Automatically enriches commits with Inspector metadata

INSPECTOR_LOG=".inspector/hook.log"

run_enrich() {
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] post-commit hook triggered" >> "$INSPECTOR_LOG"
  "$@" >> "$INSPECTOR_LOG" 2>&1
  EXIT_CODE=$?
  if [ $EXIT_CODE -ne 0 ]; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] enrich failed (exit $EXIT_CODE), command: $*" >> "$INSPECTOR_LOG"
  fi
  return $EXIT_CODE
}

if command -v inspector >/dev/null 2>&1; then
  run_enrich inspector enrich || true
elif [ -f "./node_modules/.bin/inspector" ]; then
  run_enrich ./node_modules/.bin/inspector enrich || true
elif command -v npx >/dev/null 2>&1; then
  run_enrich npx --yes vibe-inspector enrich || true
else
  mkdir -p .inspector
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] inspector not found (not in PATH, node_modules, or npx)" >> "$INSPECTOR_LOG"
fi
`;

  const hooksDir = join(projectRoot, '.git', 'hooks');
  await mkdir(hooksDir, { recursive: true });
  await writeFile(hookPath, hookContent, 'utf-8');
  await chmod(hookPath, 0o755);
}

function parseOnlyOptions(only?: string): Set<PlatformId> | null {
  if (!only) {
    return null;
  }
  const ids = only.split(',').map(v => v.trim()).filter(Boolean);
  return new Set(ids as PlatformId[]);
}

export async function runInstall(options: InstallOptions): Promise<void> {
  const selected = parseOnlyOptions(options.only);
  const detections = await detectPlatforms();
  const targets = detections.filter(p => !selected || selected.has(p.id));

  console.log('Vibe Inspector Installer v0.3.1');
  console.log('================================\n');
  console.log('Detecting AI platforms...');
  for (const p of targets) {
    if (p.detected) {
      console.log(`  [ok] ${p.name}`);
    } else {
      console.log(`  [--] ${p.name} (not detected)`);
    }
  }

  console.log('\nConfiguring MCP Server...');
  let configuredCount = 0;
  for (const p of targets) {
    if (!p.detected) {
      console.log(`  [--] ${p.name} skipped (not detected)`);
      continue;
    }

    try {
      let status: 'created' | 'updated' | 'skipped';
      if (p.id === 'codex') {
        status = await upsertCodexConfig(p.configPath);
      } else {
        status = await upsertJsonMcpConfig(p.configPath);
      }
      const icon = status === 'skipped' ? '[==]' : '[ok]';
      console.log(`  ${icon} ${p.name} -> ${p.configPath} (${status})`);
      if (status !== 'skipped') {
        configuredCount += 1;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.log(`  [xx] ${p.name} failed: ${message}`);
    }
  }

  if (!options.skipProject) {
    console.log('\nInitializing project...');
    const projectRoot = process.cwd();
    if (await isInitialized(projectRoot)) {
      console.log('  [==] Inspector already initialized in this project');
    } else {
      const projectName = projectRoot.split('/').pop() || 'unnamed';
      await initializeInspectorDir(projectRoot, projectName);
      await installGitHook(projectRoot);
      console.log('  [ok] .inspector/ created');
      console.log('  [ok] Git hook installed');
    }
  }

  if (configuredCount === 0) {
    console.log('\nNo platform was newly configured. You can still configure MCP manually:');
    console.log('  - Claude/Cursor JSON: {"mcpServers":{"vibe-inspector":{"command":"npx","args":["-y","vibe-inspector","--mcp"]}}}');
    console.log('  - Codex TOML: [mcp_servers.vibe-inspector] with command="npx" args=["-y","vibe-inspector","--mcp"]');
  }

  console.log('\nDone. Restart your AI tools to load the new MCP config.');
  console.log('\nTip: Use "npx vibe-inspector <command>" to run CLI commands in any project.');
  console.log('     For example: npx vibe-inspector init / rebuild / timeline / impact <file>');
  console.log('     Or install globally for a shorter alias: npm install -g vibe-inspector');
}
