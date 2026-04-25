#!/usr/bin/env node

import { Command } from 'commander';
import { resolve } from 'node:path';
import { readFile, writeFile, chmod, mkdir, access } from 'node:fs/promises';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import { runInstall } from './install.js';
import {
  isInitialized,
  initializeInspectorDir,
  loadConfig,
  getInspectorDir,
  captureLatestCommit,
  captureAllCommits,
  enrichCommit,
  generateTrailers,
  saveCommitMeta,
  listCommitMetas,
  listSessions,
  queryTimeline,
  queryTopic,
  queryImpact,
  formatTimelineForAI,
  rebuildTimeline,
  rebuildAllTopicIndexes,
  rebuildImpactGraph,
  updateImpactGraph,
  createSessionId,
  createEmptySession,
  saveSession,
  loadBridge,
  saveBridge,
} from '../lib/index.js';

const program = new Command();

program
  .name('inspector')
  .description('Vibe Inspector -- 双轨制 AI 代码监察员')
  .version('0.3.1');

program
  .command('install')
  .description('一条命令安装并配置主流 AI 平台集成')
  .option('--only <platforms>', '仅配置指定平台，逗号分隔: claude-code,claude-desktop,cursor,codex')
  .option('--skip-project', '跳过当前项目初始化，仅写入平台 MCP 配置')
  .action(async (options) => {
    await runInstall({
      only: options.only,
      skipProject: options.skipProject,
    });
  });

program
  .command('init')
  .description('在当前项目中初始化 Inspector')
  .option('-n, --name <name>', '项目名称')
  .action(async (options) => {
    const projectRoot = process.cwd();

    if (await isInitialized(projectRoot)) {
      console.log('Inspector 已初始化。');
      return;
    }

    const projectName = options.name || projectRoot.split('/').pop() || 'unnamed';
    const config = await initializeInspectorDir(projectRoot, projectName);

    await installGitHook(projectRoot);
    const hookStatus = await verifyGitHook(projectRoot);

    console.log(`Inspector 已初始化。`);
    console.log(`  项目: ${config.project_name}`);
    console.log(`  目录: .inspector/`);
    console.log(`  Git hook: ${hookStatus}`);
  });

program
  .command('status')
  .description('查看 Inspector 状态')
  .action(async () => {
    const projectRoot = process.cwd();

    if (!(await isInitialized(projectRoot))) {
      console.log('Inspector 未初始化。运行 `inspector init` 开始。');
      return;
    }

    const config = await loadConfig(projectRoot);
    const commits = await listCommitMetas(projectRoot);
    const sessions = await listSessions(projectRoot);

    console.log(`Vibe Inspector v${config.version}`);
    console.log(`项目: ${config.project_name}`);
    console.log(`创建: ${config.created_at}`);
    console.log(`已记录: ${commits.length} 次提交, ${sessions.length} 次会话`);
  });

program
  .command('timeline')
  .description('查看项目时间线概览')
  .option('-p, --period <period>', '筛选时间段 (如 2026-03)')
  .option('--ai', '输出 AI 友好格式')
  .action(async (options) => {
    const projectRoot = process.cwd();

    if (!(await isInitialized(projectRoot))) {
      console.log('Inspector 未初始化。');
      return;
    }

    const timeline = await queryTimeline(projectRoot, options.period);

    if (options.ai) {
      console.log(formatTimelineForAI(timeline));
      return;
    }

    console.log(`项目: ${timeline.project}`);
    console.log(`总计: ${timeline.total_commits} 次提交, ${timeline.total_sessions} 次会话\n`);

    for (const entry of timeline.timeline) {
      console.log(`[${entry.period}] ${entry.summary}`);
      console.log(`  ${entry.commits} 次提交, ${entry.key_decisions} 个关键决策`);
      console.log(`  主题: ${entry.topics.join(', ')}\n`);
    }

    if (timeline.active_constraints.length > 0) {
      console.log('活跃约束:');
      for (const c of timeline.active_constraints) {
        console.log(`  - ${c}`);
      }
    }
  });

program
  .command('topic <name>')
  .description('查看特定主题的历史索引')
  .action(async (name) => {
    const projectRoot = process.cwd();

    if (!(await isInitialized(projectRoot))) {
      console.log('Inspector 未初始化。');
      return;
    }

    const topic = await queryTopic(projectRoot, name);
    if (!topic) {
      console.log(`未找到主题: ${name}`);
      return;
    }

    console.log(`主题: ${topic.topic}`);
    console.log(`描述: ${topic.description}\n`);

    for (const entry of topic.entries) {
      const typeLabel = entry.type === 'decision' ? '决策' :
                        entry.type === 'failed_attempt' ? '失败尝试' :
                        entry.type === 'constraint' ? '约束' : '里程碑';
      console.log(`[${entry.timestamp.split('T')[0]}] [${typeLabel}] ${entry.summary}`);
      if (entry.files.length > 0) {
        console.log(`  文件: ${entry.files.join(', ')}`);
      }
      console.log();
    }
  });

program
  .command('impact <file>')
  .description('分析文件的影响点')
  .action(async (file) => {
    const projectRoot = process.cwd();

    if (!(await isInitialized(projectRoot))) {
      console.log('Inspector 未初始化。');
      return;
    }

    const result = await queryImpact(projectRoot, file);

    const riskLabel = result.risk_level === 'high' ? '高' :
                      result.risk_level === 'medium' ? '中' : '低';
    console.log(`影响点分析: ${result.query}`);
    console.log(`风险等级: ${riskLabel}`);
    console.log(`${result.summary}\n`);

    if (result.cochange_files.high.length > 0) {
      console.log('强关联文件:');
      for (const f of result.cochange_files.high) {
        console.log(`  ${f.file} (共变率 ${f.rate})`);
      }
    }

    if (result.cochange_files.medium.length > 0) {
      console.log('中等关联文件:');
      for (const f of result.cochange_files.medium) {
        console.log(`  ${f.file} (共变率 ${f.rate})`);
      }
    }

    if (result.active_constraints.length > 0) {
      console.log('\n活跃约束:');
      for (const c of result.active_constraints) {
        console.log(`  [${c.id}] ${c.description}`);
      }
    }

    if (result.failed_attempts.length > 0) {
      console.log('\n失败记忆:');
      for (const f of result.failed_attempts) {
        console.log(`  ${f.summary}`);
      }
    }
  });

program
  .command('capture')
  .description('手动捕获当前会话上下文')
  .option('-s, --summary <summary>', '会话摘要')
  .action(async (options) => {
    const projectRoot = process.cwd();

    if (!(await isInitialized(projectRoot))) {
      console.log('Inspector 未初始化。');
      return;
    }

    const sessionId = createSessionId();
    const session = createEmptySession(sessionId);

    if (options.summary) {
      session.intent.summary = options.summary;
    }

    await saveSession(projectRoot, session);
    const bridge = await loadBridge(projectRoot);
    bridge.session_to_commits[sessionId] = [];
    await saveBridge(projectRoot, bridge);
    console.log(`会话已捕获: ${sessionId}`);
    console.log(`编辑 .inspector/sessions/${sessionId}.json 以添加更多信息。`);
  });

program
  .command('rebuild')
  .description('从历史数据重建所有索引')
  .action(async () => {
    const projectRoot = process.cwd();

    if (!(await isInitialized(projectRoot))) {
      console.log('Inspector 未初始化。');
      return;
    }

    console.log('正在扫描 Git 历史...');
    try {
      const commits = await captureAllCommits(projectRoot);
      console.log(`发现 ${commits.length} 个提交。`);

      for (const raw of commits) {
        const meta = enrichCommit(raw);
        await saveCommitMeta(projectRoot, meta);
        await updateImpactGraph(projectRoot, meta);
      }

      console.log('正在重建影响点图谱...');
      await rebuildImpactGraph(projectRoot);

      console.log('正在重建时间线...');
      await rebuildTimeline(projectRoot);

      console.log('正在重建主题索引...');
      await rebuildAllTopicIndexes(projectRoot);

      console.log('重建完成。');
    } catch (err) {
      console.error('重建失败:', err);
    }
  });

program
  .command('enrich')
  .description('增强最近一次提交的元数据')
  .action(async () => {
    const projectRoot = process.cwd();

    if (!(await isInitialized(projectRoot))) {
      console.log('Inspector 未初始化。');
      return;
    }

    try {
      const raw = await captureLatestCommit(projectRoot);
      const meta = enrichCommit(raw);
      await saveCommitMeta(projectRoot, meta);
      await updateImpactGraph(projectRoot, meta);

      const bridge = await loadBridge(projectRoot);
      if (!bridge.commit_to_sessions[meta.commit_hash]) {
        bridge.commit_to_sessions[meta.commit_hash] = [];
      }
      if (meta.session_id) {
        bridge.commit_to_sessions[meta.commit_hash].push(meta.session_id);
        if (!bridge.session_to_commits[meta.session_id]) {
          bridge.session_to_commits[meta.session_id] = [];
        }
        bridge.session_to_commits[meta.session_id].push(meta.commit_hash);
      }
      await saveBridge(projectRoot, bridge);

      await rebuildTimeline(projectRoot);

      console.log(`已增强提交: ${meta.commit_hash.substring(0, 7)}`);
      console.log(`  意图: ${meta.intent.summary}`);
      console.log(`  类别: ${meta.intent.category}`);
      console.log(`  影响文件: ${meta.impact.files_changed.join(', ')}`);

      const trailers = generateTrailers(meta);
      console.log(`\nTrailers:\n${trailers}`);
    } catch (err) {
      console.error('增强失败:', err);
    }
  });

async function verifyGitHook(projectRoot: string): Promise<string> {
  const hookPath = join(projectRoot, '.git', 'hooks', 'post-commit');

  try {
    await access(hookPath);
  } catch {
    return '未安装（.git/hooks 目录不存在，可能不是 Git 仓库）';
  }

  const content = await readFile(hookPath, 'utf-8');
  if (!content.includes('inspector enrich')) {
    return '已安装但未包含 inspector enrich（可能被其他工具覆盖）';
  }

  let inspectorFound = false;
  try {
    execSync('command -v inspector', { stdio: 'ignore' });
    inspectorFound = true;
  } catch {
    try {
      await access(join(projectRoot, 'node_modules', '.bin', 'inspector'));
      inspectorFound = true;
    } catch {
      try {
        execSync('command -v npx', { stdio: 'ignore' });
        inspectorFound = true;
      } catch {
        // none found
      }
    }
  }

  if (!inspectorFound) {
    return '已安装但 inspector 命令不可达（不在 PATH、node_modules 和 npx 中均未找到）';
  }

  return '已安装 ✓（.git/hooks/post-commit）';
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

  try {
    const hooksDir = join(projectRoot, '.git', 'hooks');
    await mkdir(hooksDir, { recursive: true });
    await writeFile(hookPath, hookContent, 'utf-8');
    await chmod(hookPath, 0o755);
  } catch {
    console.log('  注意: 无法自动安装 Git hook，请手动配置。');
  }
}

if (process.argv.includes('--mcp')) {
  import('../mcp/server.js').catch(console.error);
} else {
  program.parse();
}
