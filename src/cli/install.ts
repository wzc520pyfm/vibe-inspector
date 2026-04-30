import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { homedir, platform } from 'node:os';

type PlatformId = 'claude-code' | 'claude-desktop' | 'cursor' | 'codex';

type PlatformDetection = {
  id: PlatformId;
  name: string;
  detected: boolean;
  configPath: string;
};

type InstallOptions = {
  only?: string;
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

  return [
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

  console.log('Vibe Inspector Installer');
  console.log('========================\n');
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

  if (configuredCount === 0) {
    console.log('\nNo platform was newly configured. You can still configure MCP manually:');
    console.log('  - Claude/Cursor JSON: {"mcpServers":{"vibe-inspector":{"command":"npx","args":["-y","vibe-inspector","--mcp"]}}}');
    console.log('  - Codex TOML: [mcp_servers.vibe-inspector] with command="npx" args=["-y","vibe-inspector","--mcp"]');
  }

  console.log('\nDone. Restart your AI tools to load the new MCP config.');
  console.log('\nTip: Timeline / impact / topic are computed from Git on demand via MCP tools.');
  console.log('     CLI: npx vibe-inspector timeline | topic <name> | impact <file>');
  console.log('     Sessions (team-shared): npx vibe-inspector capture  or  inspector_capture MCP');
  console.log('\nGit: If an older Inspector wrote .git/hooks/post-commit (runs enrich on every commit), remove it:');
  console.log('     npx vibe-inspector uninstall-hook');
}
