#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  computeTimeline,
  formatTimelineForAI,
  computeTopicIndex,
  computeImpactForFile,
  computeDetail,
  listDistinctTopicNames,
  createSessionId,
  createEmptySession,
  saveSession,
} from '../lib/index.js';

function resolveProjectRoot(): string {
  return process.env.INSPECTOR_PROJECT_ROOT || process.cwd();
}

const server = new McpServer({
  name: 'vibe-inspector',
  version: '0.4.0',
});

server.tool(
  'inspector_timeline',
  'Query project development timeline overview. Returns monthly summaries, key decisions count, and active constraints. Use at session start to understand project history. Data is computed from Git history on demand.',
  { period: z.string().optional().describe('Filter by time period, e.g. "2026-03"') },
  async ({ period }) => {
    const root = resolveProjectRoot();
    try {
      const timeline = await computeTimeline(root, period);
      return { content: [{ type: 'text', text: formatTimelineForAI(timeline) }] };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { content: [{ type: 'text', text: `Timeline failed: ${msg}` }] };
    }
  },
);

server.tool(
  'inspector_topic',
  'Query topic index for a specific domain or file. Returns historical decisions and milestones related to the topic. Data is computed from Git history and saved sessions on demand.',
  { topic: z.string().describe('Topic name (e.g. "auth") or file path (e.g. "src/auth/login.ts")') },
  async ({ topic }) => {
    const root = resolveProjectRoot();
    const result = await computeTopicIndex(root, topic);
    if (!result) {
      const names = await listDistinctTopicNames(root);
      const hint = names.length > 0 ? `可用主题/目录片段: ${names.join(', ')}` : '暂无匹配记录。';
      return { content: [{ type: 'text', text: `未找到主题: ${topic}\n${hint}` }] };
    }
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  'inspector_impact',
  'Analyze impact points for a file before modification. Returns co-change files, active constraints, and risk level. Data is computed from Git history on demand.',
  { file: z.string().describe('File path to analyze, e.g. "src/auth/login.ts"') },
  async ({ file }) => {
    const root = resolveProjectRoot();
    const result = await computeImpactForFile(root, file);
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  'inspector_detail',
  'Read full record for a session or commit. Use when summaries are insufficient. Commits are resolved from Git; sessions are read from .inspector/sessions/.',
  { ref: z.string().describe('Reference: session ID, commit hash, or path like "sessions/abc123.json"') },
  async ({ ref }) => {
    const root = resolveProjectRoot();
    const result = await computeDetail(root, ref);
    if (!result) {
      return { content: [{ type: 'text', text: `未找到记录: ${ref}` }] };
    }
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  'inspector_capture',
  'Capture current session context. Saves intent, decisions, and constraints from the current AI conversation under .inspector/sessions/ for team sharing.',
  {
    summary: z.string().describe('One-line summary of what this session accomplished'),
    motivation: z.string().optional().describe('Why this work was needed'),
    decisions: z.array(z.string()).optional().describe('Key decisions made in this session'),
    constraints: z.array(z.string()).optional().describe('Constraints discovered during this session'),
    files: z.array(z.string()).optional().describe('Files touched in this session'),
  },
  async ({ summary, motivation, decisions, constraints, files }) => {
    const root = resolveProjectRoot();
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
        text: `会话已捕获: ${sessionId}\n摘要: ${summary}\n（已写入 .inspector/sessions/${sessionId}.json，可纳入 Git 与团队共享）`,
      }],
    };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
