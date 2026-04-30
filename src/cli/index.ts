#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { readFile, unlink, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Command } from 'commander';
import { runInstall } from './install.js';
import {
  getProjectDisplayName,
  getAllCommitMetas,
  listSessions,
  computeTimeline,
  computeTopicIndex,
  computeImpactForFile,
  formatTimelineForAI,
  createSessionId,
  createEmptySession,
  saveSession,
} from '../lib/index.js';

const pkgPath = join(dirname(fileURLToPath(import.meta.url)), '../../package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as { version: string };

const program = new Command();

program
  .name('inspector')
  .description('Vibe Inspector -- 双轨制 AI 代码监察员')
  .version(pkg.version);

program
  .command('install')
  .description('一条命令安装并配置主流 AI 平台 MCP')
  .option('--only <platforms>', '仅配置指定平台，逗号分隔: claude-code,claude-desktop,cursor,codex')
  .action(async (options) => {
    await runInstall({ only: options.only });
  });

program
  .command('uninstall-hook')
  .description('移除本仓库中由旧版 Vibe Inspector 安装的 Git post-commit hook（当前版本不再使用 hook）')
  .action(async () => {
    const projectRoot = process.cwd();
    const hookPath = join(projectRoot, '.git', 'hooks', 'post-commit');
    try {
      await access(hookPath);
    } catch {
      console.log('未找到 .git/hooks/post-commit，无需处理。');
      return;
    }
    const content = await readFile(hookPath, 'utf-8');
    const looksLikeVibeInspector =
      content.includes('Vibe Inspector post-commit hook') ||
      (content.includes('INSPECTOR_LOG') &&
        (content.includes('inspector enrich') || content.includes('vibe-inspector enrich')));
    if (!looksLikeVibeInspector) {
      console.log('当前 post-commit 脚本不包含 Vibe Inspector 的典型内容，未自动删除。');
      console.log(`请手动检查: ${hookPath}`);
      return;
    }
    await unlink(hookPath);
    console.log('已删除 .git/hooks/post-commit（旧版 Vibe Inspector 安装的脚本）。');
    console.log('若你曾在同一文件中合并过其他工具的 hook，请从备份或 git 历史中恢复并手动编辑。');
  });

program
  .command('status')
  .description('查看 Inspector 状态（Git 提交数与会话数）')
  .action(async () => {
    const projectRoot = process.cwd();
    try {
      const project = await getProjectDisplayName(projectRoot);
      const metas = await getAllCommitMetas(projectRoot);
      const sessions = await listSessions(projectRoot);
      console.log(`Vibe Inspector v${pkg.version}`);
      console.log(`项目: ${project}`);
      console.log(`Git 提交: ${metas.length}（按需从 Git 计算时间线/影响点）`);
      console.log(`已保存会话: ${sessions.length}（.inspector/sessions/）`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error('状态读取失败:', msg);
    }
  });

program
  .command('timeline')
  .description('查看项目时间线概览（从 Git 实时计算）')
  .option('-p, --period <period>', '筛选时间段 (如 2026-03)')
  .option('--ai', '输出 AI 友好格式')
  .action(async (options) => {
    const projectRoot = process.cwd();
    try {
      const timeline = await computeTimeline(projectRoot, options.period);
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
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error('时间线失败:', msg);
    }
  });

program
  .command('topic <name>')
  .description('查看特定主题或路径相关的历史（从 Git + 会话实时计算）')
  .action(async (name) => {
    const projectRoot = process.cwd();
    try {
      const topic = await computeTopicIndex(projectRoot, name);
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
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error('主题查询失败:', msg);
    }
  });

program
  .command('impact <file>')
  .description('分析文件的影响点（从 Git 实时计算）')
  .action(async (file) => {
    const projectRoot = process.cwd();
    try {
      const result = await computeImpactForFile(projectRoot, file);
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
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error('影响分析失败:', msg);
    }
  });

program
  .command('capture')
  .description('手动捕获当前会话上下文到 .inspector/sessions/')
  .option('-s, --summary <summary>', '会话摘要')
  .action(async (options) => {
    const projectRoot = process.cwd();
    const sessionId = createSessionId();
    const session = createEmptySession(sessionId);
    if (options.summary) {
      session.intent.summary = options.summary;
    }
    await saveSession(projectRoot, session);
    console.log(`会话已捕获: ${sessionId}`);
    console.log(`编辑 .inspector/sessions/${sessionId}.json 以添加更多信息。`);
  });

if (process.argv.includes('--mcp')) {
  import('../mcp/server.js').catch(console.error);
} else {
  program.parse();
}
