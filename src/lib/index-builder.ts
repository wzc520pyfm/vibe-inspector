import { listCommitMetas, loadCommitMeta, listSessions, loadSession, saveTimeline, saveTopicIndex, listTopics, loadTopicIndex } from './store.js';
import { loadConfig } from './config.js';
import type { Timeline, TimelineEntry, TopicIndex, TopicEntry } from './types.js';

function getYearMonth(timestamp: string): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function inferTopics(files: string[]): string[] {
  const topics = new Set<string>();
  for (const file of files) {
    const parts = file.split('/');
    if (parts.length >= 2) {
      topics.add(parts[parts.length - 2]);
    }
    const ext = file.split('.').pop()?.toLowerCase();
    if (ext === 'test' || ext === 'spec' || file.includes('test') || file.includes('spec')) {
      topics.add('testing');
    }
  }
  return [...topics];
}

export async function rebuildTimeline(projectRoot: string): Promise<Timeline> {
  const config = await loadConfig(projectRoot);
  const commitHashes = await listCommitMetas(projectRoot);
  const sessionIds = await listSessions(projectRoot);

  const periodMap = new Map<string, { commits: number; decisions: number; topics: Set<string>; summaries: string[] }>();
  const allConstraints = new Set<string>();

  for (const hash of commitHashes) {
    const meta = await loadCommitMeta(projectRoot, hash);
    if (!meta) continue;
    const period = getYearMonth(meta.timestamp);
    if (!periodMap.has(period)) {
      periodMap.set(period, { commits: 0, decisions: 0, topics: new Set(), summaries: [] });
    }
    const p = periodMap.get(period)!;
    p.commits += 1;
    p.summaries.push(meta.intent.summary);
    for (const t of inferTopics(meta.impact.files_changed)) {
      p.topics.add(t);
    }
    for (const c of meta.impact.constraints_applied) {
      allConstraints.add(c);
    }
  }

  for (const sid of sessionIds) {
    const session = await loadSession(projectRoot, sid);
    if (!session) continue;
    const period = getYearMonth(session.timestamp);
    if (!periodMap.has(period)) {
      periodMap.set(period, { commits: 0, decisions: 0, topics: new Set(), summaries: [] });
    }
    const p = periodMap.get(period)!;
    p.decisions += session.decisions.length;
    if (session.intent.summary) {
      p.summaries.push(session.intent.summary);
    }
    for (const c of session.constraints_discovered) {
      allConstraints.add(c);
    }
    for (const ft of session.files_touched) {
      for (const t of inferTopics([ft.path])) {
        p.topics.add(t);
      }
    }
  }

  const sortedPeriods = [...periodMap.keys()].sort();
  const timelineEntries: TimelineEntry[] = sortedPeriods.map(period => {
    const p = periodMap.get(period)!;
    const uniqueSummaries = [...new Set(p.summaries)];
    const summary = uniqueSummaries.slice(0, 3).join('; ') || '无摘要';
    return {
      period,
      summary,
      key_decisions: p.decisions,
      commits: p.commits,
      topics: [...p.topics],
    };
  });

  const timeline: Timeline = {
    project: config.project_name,
    generated_at: new Date().toISOString(),
    total_sessions: sessionIds.length,
    total_commits: commitHashes.length,
    timeline: timelineEntries,
    active_constraints: [...allConstraints],
  };

  await saveTimeline(projectRoot, timeline);
  return timeline;
}

export async function addToTopicIndex(
  projectRoot: string,
  topicName: string,
  entry: TopicEntry,
): Promise<void> {
  let index = await loadTopicIndex(projectRoot, topicName);
  if (!index) {
    index = {
      topic: topicName,
      description: `${topicName} 相关的决策和变更`,
      entries: [],
    };
  }

  const existing = index.entries.findIndex(e => e.id === entry.id);
  if (existing >= 0) {
    index.entries[existing] = entry;
  } else {
    index.entries.push(entry);
  }

  index.entries.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  await saveTopicIndex(projectRoot, index);
}

export async function rebuildAllTopicIndexes(projectRoot: string): Promise<void> {
  const sessionIds = await listSessions(projectRoot);

  for (const sid of sessionIds) {
    const session = await loadSession(projectRoot, sid);
    if (!session) continue;

    const topics = inferTopics(session.files_touched.map(f => f.path));
    for (const topic of topics) {
      for (const decision of session.decisions) {
        await addToTopicIndex(projectRoot, topic, {
          id: `${sid}-decision-${session.decisions.indexOf(decision)}`,
          timestamp: session.timestamp,
          type: 'decision',
          summary: decision.decision,
          session_id: sid,
          commits: session.commits_produced,
          files: session.files_touched.map(f => f.path),
          detail_ref: `sessions/${sid}.json`,
        });
      }
    }
  }
}
