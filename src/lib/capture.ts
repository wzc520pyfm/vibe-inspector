import { simpleGit } from 'simple-git';
import { randomUUID } from 'node:crypto';
import type { SessionRecord } from './types.js';

function filterInspectorFiles(files: string[]): string[] {
  return files.filter(f => !f.startsWith('.inspector/') && !f.startsWith('.inspector\\'));
}

export interface RawCommitInfo {
  hash: string;
  message: string;
  timestamp: string;
  files_changed: string[];
  diff_stat: string;
}

export async function captureLatestCommit(projectRoot: string): Promise<RawCommitInfo> {
  const git = simpleGit(projectRoot);
  const log = await git.log({ maxCount: 1 });
  const latest = log.latest;
  if (!latest) {
    throw new Error('No commits found in repository');
  }

  const diffSummary = await git.diffSummary([`${latest.hash}~1`, latest.hash]).catch(() =>
    git.diffSummary([latest.hash]),
  );

  return {
    hash: latest.hash,
    message: latest.message,
    timestamp: latest.date,
    files_changed: filterInspectorFiles(diffSummary.files.map((f) => f.file)),
    diff_stat: `${diffSummary.insertions} insertions, ${diffSummary.deletions} deletions`,
  };
}

export async function captureCommitByHash(projectRoot: string, hash: string): Promise<RawCommitInfo> {
  const git = simpleGit(projectRoot);
  const log = await git.log({ maxCount: 1, from: hash, to: hash });
  const commit = log.latest;
  if (!commit) {
    throw new Error(`Commit ${hash} not found`);
  }

  const diffSummary = await git.diffSummary([`${hash}~1`, hash]).catch(() => git.diffSummary([hash]));

  return {
    hash: commit.hash,
    message: commit.message,
    timestamp: commit.date,
    files_changed: filterInspectorFiles(diffSummary.files.map((f) => f.file)),
    diff_stat: `${diffSummary.insertions} insertions, ${diffSummary.deletions} deletions`,
  };
}

export async function captureAllCommits(projectRoot: string): Promise<RawCommitInfo[]> {
  const git = simpleGit(projectRoot);
  const log = await git.log();
  const results: RawCommitInfo[] = [];

  for (const entry of log.all) {
    const diffSummary = await git.diffSummary([`${entry.hash}~1`, entry.hash]).catch(() =>
      git.diffSummary([entry.hash]),
    );
    results.push({
      hash: entry.hash,
      message: entry.message,
      timestamp: entry.date,
      files_changed: filterInspectorFiles(diffSummary.files.map((f) => f.file)),
      diff_stat: `${diffSummary.insertions} insertions, ${diffSummary.deletions} deletions`,
    });
  }

  return results;
}

export function createSessionId(): string {
  return randomUUID();
}

export function createEmptySession(sessionId: string): SessionRecord {
  return {
    session_id: sessionId,
    timestamp: new Date().toISOString(),
    intent: { summary: '' },
    decisions: [],
    constraints_discovered: [],
    files_touched: [],
    commits_produced: [],
  };
}
