import { loadTimeline, loadTopicIndex, listTopics, loadSession, loadCommitMeta } from './store.js';
import type { Timeline, TopicIndex, SessionRecord, CommitMeta } from './types.js';

export async function queryTimeline(projectRoot: string, period?: string): Promise<Timeline> {
  const timeline = await loadTimeline(projectRoot);
  if (!period) return timeline;

  return {
    ...timeline,
    timeline: timeline.timeline.filter(t => t.period.startsWith(period)),
  };
}

export async function queryTopic(projectRoot: string, topicOrFile: string): Promise<TopicIndex | null> {
  const topic = await loadTopicIndex(projectRoot, topicOrFile);
  if (topic) return topic;

  const allTopics = await listTopics(projectRoot);
  for (const t of allTopics) {
    const idx = await loadTopicIndex(projectRoot, t);
    if (!idx) continue;
    const hasFile = idx.entries.some(e => e.files.includes(topicOrFile));
    if (hasFile) return idx;
  }

  return null;
}

export async function queryDetail(
  projectRoot: string,
  ref: string,
): Promise<SessionRecord | CommitMeta | null> {
  if (ref.startsWith('sessions/')) {
    const sessionId = ref.replace('sessions/', '').replace('.json', '');
    return loadSession(projectRoot, sessionId);
  }
  if (ref.startsWith('commits/')) {
    const hash = ref.replace('commits/', '').replace('.json', '');
    return loadCommitMeta(projectRoot, hash);
  }

  const session = await loadSession(projectRoot, ref);
  if (session) return session;

  const commit = await loadCommitMeta(projectRoot, ref);
  if (commit) return commit;

  return null;
}

export function formatTimelineForAI(timeline: Timeline): string {
  const lines: string[] = [];
  lines.push(`[Inspector] 项目 ${timeline.project} 的开发历程概览:`);

  for (const entry of timeline.timeline) {
    lines.push(`- ${entry.period}: ${entry.summary} (${entry.key_decisions}个关键决策, ${entry.commits}次提交)`);
  }

  if (timeline.active_constraints.length > 0) {
    lines.push(`活跃约束: ${timeline.active_constraints.join(' | ')}`);
  }

  lines.push(`→ 使用 inspector_topic 或 inspector_impact 获取详情`);
  return lines.join('\n');
}
