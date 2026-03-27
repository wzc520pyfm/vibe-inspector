#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  isInitialized,
  queryTimeline,
  formatTimelineForAI,
  queryTopic,
  queryImpact,
  queryDetail,
  createSessionId,
  createEmptySession,
  saveSession,
  listTopics,
} from '../lib/index.js';

function resolveProjectRoot(): string {
  return process.env.INSPECTOR_PROJECT_ROOT || process.cwd();
}

const server = new McpServer({
  name: 'vibe-inspector',
  version: '0.3.0',
});

server.tool(
  'inspector_timeline',
  'Query project development timeline overview. Returns monthly summaries, key decisions count, and active constraints. Use at session start to understand project history.',
  { period: z.string().optional().describe('Filter by time period, e.g. "2026-03"') },
  async ({ period }) => {
    const root = resolveProjectRoot();
    if (!(await isInitialized(root))) {
      return { content: [{ type: 'text', text: 'Inspector 未初始化。运行 `inspector init` 开始。' }] };
    }
    const timeline = await queryTimeline(root, period);
    return { content: [{ type: 'text', text: formatTimelineForAI(timeline) }] };
  },
);

server.tool(
  'inspector_topic',
  'Query topic index for a specific domain or file. Returns historical decisions, failed attempts, constraints, and milestones related to the topic.',
  { topic: z.string().describe('Topic name (e.g. "auth") or file path (e.g. "src/auth/login.ts")') },
  async ({ topic }) => {
    const root = resolveProjectRoot();
    if (!(await isInitialized(root))) {
      return { content: [{ type: 'text', text: 'Inspector 未初始化。' }] };
    }
    const result = await queryTopic(root, topic);
    if (!result) {
      const topics = await listTopics(root);
      const hint = topics.length > 0
        ? `可用主题: ${topics.join(', ')}`
        : '暂无主题索引。';
      return { content: [{ type: 'text', text: `未找到主题: ${topic}\n${hint}` }] };
    }
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  'inspector_impact',
  'Analyze impact points for a file before modification. Returns co-change files, active constraints, failed attempt memories, and risk level. ALWAYS use before modifying code.',
  { file: z.string().describe('File path to analyze, e.g. "src/auth/login.ts"') },
  async ({ file }) => {
    const root = resolveProjectRoot();
    if (!(await isInitialized(root))) {
      return { content: [{ type: 'text', text: 'Inspector 未初始化。' }] };
    }
    const result = await queryImpact(root, file);
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  'inspector_detail',
  'Read full record for a session or commit. Use when topic index summaries are insufficient and you need complete context about a decision or change.',
  { ref: z.string().describe('Reference: session ID, commit hash, or path like "sessions/abc123.json"') },
  async ({ ref }) => {
    const root = resolveProjectRoot();
    if (!(await isInitialized(root))) {
      return { content: [{ type: 'text', text: 'Inspector 未初始化。' }] };
    }
    const result = await queryDetail(root, ref);
    if (!result) {
      return { content: [{ type: 'text', text: `未找到记录: ${ref}` }] };
    }
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  'inspector_capture',
  'Capture current session context. Saves intent, decisions, and constraints from the current AI conversation for future reference.',
  {
    summary: z.string().describe('One-line summary of what this session accomplished'),
    motivation: z.string().optional().describe('Why this work was needed'),
    decisions: z.array(z.string()).optional().describe('Key decisions made in this session'),
    constraints: z.array(z.string()).optional().describe('Constraints discovered during this session'),
    files: z.array(z.string()).optional().describe('Files touched in this session'),
  },
  async ({ summary, motivation, decisions, constraints, files }) => {
    const root = resolveProjectRoot();
    if (!(await isInitialized(root))) {
      return { content: [{ type: 'text', text: 'Inspector 未初始化。' }] };
    }
    const sessionId = createSessionId();
    const session = createEmptySession(sessionId);
    session.intent.summary = summary;
    session.intent.motivation = motivation;
    if (decisions) {
      session.decisions = decisions.map(d => ({ decision: d }));
    }
    if (constraints) {
      session.constraints_discovered = constraints;
    }
    if (files) {
      session.files_touched = files.map(f => ({ path: f, change_type: 'minor_update' as const }));
    }
    await saveSession(root, session);
    return {
      content: [{
        type: 'text',
        text: `会话已捕获: ${sessionId}\n摘要: ${summary}`,
      }],
    };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
