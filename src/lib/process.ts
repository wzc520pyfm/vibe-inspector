import type { RawCommitInfo } from './capture.js';
import type { CommitMeta, SessionRecord } from './types.js';

function categorizeCommit(message: string): CommitMeta['intent']['category'] {
  const lower = message.toLowerCase();
  if (lower.startsWith('feat') || lower.includes('add ') || lower.includes('new ')) return 'feature';
  if (lower.startsWith('fix') || lower.includes('bug') || lower.includes('patch')) return 'fix';
  if (lower.startsWith('refactor') || lower.includes('refactor')) return 'refactor';
  if (lower.startsWith('doc') || lower.includes('readme')) return 'docs';
  if (lower.startsWith('test') || lower.includes('test')) return 'test';
  return 'chore';
}

function extractSummary(message: string): string {
  const firstLine = message.split('\n')[0].trim();
  const prefixMatch = firstLine.match(
    /^(?:feat|fix|refactor|docs|test|chore|style|perf|ci|build)(?:\(.*?\))?:\s*/i,
  );
  if (prefixMatch) {
    return firstLine.slice(prefixMatch[0].length);
  }
  return firstLine;
}

function extractMotivation(message: string): string | undefined {
  const lines = message.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1) {
    return lines.slice(1).join(' ');
  }
  return undefined;
}

export function enrichCommit(raw: RawCommitInfo, sessionId?: string): CommitMeta {
  return {
    commit_hash: raw.hash,
    timestamp: raw.timestamp,
    session_id: sessionId,
    message: raw.message,
    intent: {
      summary: extractSummary(raw.message),
      motivation: extractMotivation(raw.message),
      category: categorizeCommit(raw.message),
    },
    impact: {
      files_changed: raw.files_changed,
      cochange_candidates: [],
      constraints_applied: [],
    },
    context_refs: {
      decisions: [],
      related_commits: [],
      failed_attempts: [],
    },
  };
}

export function generateTrailers(meta: CommitMeta): string {
  const trailers: string[] = [];
  if (meta.session_id) {
    trailers.push(`Inspector-Session: ${meta.session_id}`);
  }
  trailers.push(`Inspector-Intent: ${meta.intent.summary}`);
  if (meta.impact.files_changed.length > 0) {
    trailers.push(`Inspector-Impact: ${meta.impact.files_changed.join(', ')}`);
  }
  if (meta.impact.constraints_applied.length > 0) {
    trailers.push(`Inspector-Constraint: ${meta.impact.constraints_applied.join(', ')}`);
  }
  return trailers.join('\n');
}

export function extractSessionIntent(
  conversationText: string,
  filesModified: string[],
): Partial<SessionRecord> {
  const lines = conversationText.split('\n').filter((l) => l.trim());
  const summary = lines[0] || 'Unknown session intent';

  return {
    intent: {
      summary,
      motivation: lines.length > 1 ? lines.slice(1, 3).join(' ') : undefined,
    },
    files_touched: filesModified.map((path) => ({
      path,
      change_type: 'minor_update' as const,
    })),
    decisions: [],
    constraints_discovered: [],
  };
}
