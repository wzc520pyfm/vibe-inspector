import { basename } from 'node:path';
import { simpleGit } from 'simple-git';
import { captureAllCommits, captureCommitByHash } from './capture.js';
import { enrichCommit } from './process.js';
import { loadSession, listSessions } from './store.js';
import type {
  CommitMeta,
  ImpactQueryResult,
  SessionRecord,
  Timeline,
  TimelineEntry,
  TopicEntry,
  TopicIndex,
} from './types.js';

const CACHE_TTL_MS = 30_000;
const cache = new Map<string, { value: unknown; expires: number }>();

function cacheGet<T>(key: string): T | undefined {
  const e = cache.get(key);
  if (!e) return undefined;
  if (Date.now() > e.expires) {
    cache.delete(key);
    return undefined;
  }
  return e.value as T;
}

function cacheSet(key: string, value: unknown): void {
  cache.set(key, { value, expires: Date.now() + CACHE_TTL_MS });
}

function normalizePath(p: string): string {
  return p.replace(/\\/g, '/');
}

export async function getProjectDisplayName(projectRoot: string): Promise<string> {
  const key = `projectName:${projectRoot}`;
  const hit = cacheGet<string>(key);
  if (hit) return hit;

  const git = simpleGit(projectRoot);
  try {
    const remotes = await git.getRemotes(true);
    const origin = remotes.find(r => r.name === 'origin');
    const fetchUrl = origin?.refs?.fetch;
    if (fetchUrl) {
      const m = fetchUrl.match(/[/:]([^/]+?)(?:\.git)?\/?$/);
      if (m?.[1]) {
        cacheSet(key, m[1]);
        return m[1];
      }
    }
  } catch {
    // ignore
  }
  const name = basename(projectRoot);
  cacheSet(key, name);
  return name;
}

export async function getAllCommitMetas(projectRoot: string): Promise<CommitMeta[]> {
  const key = `metas:${projectRoot}`;
  const hit = cacheGet<CommitMeta[]>(key);
  if (hit) return hit;

  try {
    const raw = await captureAllCommits(projectRoot);
    const metas = raw.map(r => enrichCommit(r));
    cacheSet(key, metas);
    return metas;
  } catch {
    cacheSet(key, []);
    return [];
  }
}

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
      topics.add(parts[parts.length - 2]!);
    }
    const ext = file.split('.').pop()?.toLowerCase();
    if (ext === 'test' || ext === 'spec' || file.includes('test') || file.includes('spec')) {
      topics.add('testing');
    }
  }
  return [...topics];
}

function isPathLikeTopic(topicOrFile: string): boolean {
  const n = normalizePath(topicOrFile);
  return n.includes('/') || n.includes('\\') || /\.[a-zA-Z0-9]+$/.test(n);
}

function commitTouchesPath(meta: CommitMeta, pathOrTopic: string): boolean {
  const needle = normalizePath(pathOrTopic);
  return meta.impact.files_changed.some(f => {
    const fNorm = normalizePath(f);
    return fNorm === needle || fNorm.endsWith(needle) || needle.endsWith(fNorm) || fNorm.includes(needle);
  });
}

function commitMatchesTopicName(meta: CommitMeta, topic: string): boolean {
  return inferTopics(meta.impact.files_changed).includes(topic);
}

export async function listDistinctTopicNames(projectRoot: string): Promise<string[]> {
  const metas = await getAllCommitMetas(projectRoot);
  const topics = new Set<string>();
  for (const m of metas) {
    for (const t of inferTopics(m.impact.files_changed)) {
      topics.add(t);
    }
  }
  const sessionIds = await listSessions(projectRoot);
  for (const sid of sessionIds) {
    const s = await loadSession(projectRoot, sid);
    if (!s) continue;
    for (const t of inferTopics(s.files_touched.map(f => f.path))) {
      topics.add(t);
    }
  }
  return [...topics].sort();
}

export async function computeTimeline(projectRoot: string, period?: string): Promise<Timeline> {
  const key = `timeline:${projectRoot}:${period ?? ''}`;
  const hit = cacheGet<Timeline>(key);
  if (hit) return hit;

  const project = await getProjectDisplayName(projectRoot);
  const metas = await getAllCommitMetas(projectRoot);
  const sessionIds = await listSessions(projectRoot);

  const periodMap = new Map<string, { commits: number; decisions: number; topics: Set<string>; summaries: string[] }>();
  const allConstraints = new Set<string>();

  for (const meta of metas) {
    const pkey = getYearMonth(meta.timestamp);
    if (!periodMap.has(pkey)) {
      periodMap.set(pkey, { commits: 0, decisions: 0, topics: new Set(), summaries: [] });
    }
    const p = periodMap.get(pkey)!;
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
    const pkey = getYearMonth(session.timestamp);
    if (!periodMap.has(pkey)) {
      periodMap.set(pkey, { commits: 0, decisions: 0, topics: new Set(), summaries: [] });
    }
    const p = periodMap.get(pkey)!;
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
  let timelineEntries: TimelineEntry[] = sortedPeriods.map(pkey => {
    const p = periodMap.get(pkey)!;
    const uniqueSummaries = [...new Set(p.summaries)];
    const summary = uniqueSummaries.slice(0, 3).join('; ') || '无摘要';
    return {
      period: pkey,
      summary,
      key_decisions: p.decisions,
      commits: p.commits,
      topics: [...p.topics],
    };
  });

  if (period) {
    timelineEntries = timelineEntries.filter(t => t.period.startsWith(period));
  }

  const timeline: Timeline = {
    project,
    generated_at: new Date().toISOString(),
    total_sessions: sessionIds.length,
    total_commits: metas.length,
    timeline: timelineEntries,
    active_constraints: [...allConstraints],
  };

  cacheSet(key, timeline);
  return timeline;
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

  lines.push('→ 使用 inspector_topic 或 inspector_impact 获取详情');
  return lines.join('\n');
}

export async function computeImpactForFile(projectRoot: string, filePath: string): Promise<ImpactQueryResult> {
  const key = `impact:${projectRoot}:${normalizePath(filePath)}`;
  const hit = cacheGet<ImpactQueryResult>(key);
  if (hit) return hit;

  const target = normalizePath(filePath);
  const metas = await getAllCommitMetas(projectRoot);
  const touching = metas.filter(m => m.impact.files_changed.some(f => normalizePath(f) === target));

  if (touching.length === 0) {
    const empty: ImpactQueryResult = {
      query: filePath,
      risk_level: 'low',
      summary: '该文件无历史记录',
      cochange_files: { high: [], medium: [] },
      active_constraints: [],
      failed_attempts: [],
      recent_decisions: [],
    };
    cacheSet(key, empty);
    return empty;
  }

  const totalChanges = touching.length;
  const cochangeCounts = new Map<string, number>();
  for (const meta of touching) {
    for (const f of meta.impact.files_changed) {
      const fn = normalizePath(f);
      if (fn === target) continue;
      cochangeCounts.set(fn, (cochangeCounts.get(fn) ?? 0) + 1);
    }
  }

  const high: ImpactQueryResult['cochange_files']['high'] = [];
  const medium: ImpactQueryResult['cochange_files']['medium'] = [];
  for (const [file, count] of cochangeCounts.entries()) {
    const rate = Math.round((count / totalChanges) * 100) / 100;
    const entry = { file, rate, reason: `共变率 ${rate}` };
    if (rate >= 0.7) high.push(entry);
    else if (rate >= 0.3) medium.push(entry);
  }

  high.sort((a, b) => b.rate - a.rate);
  medium.sort((a, b) => b.rate - a.rate);

  const active_constraints: ImpactQueryResult['active_constraints'] = [];
  const recent_decisions: ImpactQueryResult['recent_decisions'] = [];
  const sessionIds = await listSessions(projectRoot);
  for (const sid of sessionIds) {
    const s = await loadSession(projectRoot, sid);
    if (!s) continue;
    const touches = s.files_touched.some(ft => normalizePath(ft.path) === target);
    if (!touches) continue;
    for (const c of s.constraints_discovered) {
      active_constraints.push({ id: c, description: c, source: sid });
    }
    for (const d of s.decisions) {
      recent_decisions.push({
        summary: d.decision,
        date: s.timestamp.split('T')[0] ?? s.timestamp,
        detail_ref: `sessions/${sid}.json`,
      });
    }
  }

  let riskLevel: ImpactQueryResult['risk_level'] = 'low';
  if (high.length > 0 || active_constraints.length > 0) riskLevel = 'medium';

  const parts: string[] = [];
  if (high.length + medium.length > 0) {
    parts.push(`${high.length + medium.length}个关联文件`);
  }
  if (active_constraints.length > 0) parts.push(`${active_constraints.length}个活跃约束`);
  if (recent_decisions.length > 0) parts.push(`${recent_decisions.length}条相关决策`);

  const result: ImpactQueryResult = {
    query: filePath,
    risk_level: riskLevel,
    summary: parts.length > 0 ? `该文件有${parts.join('、')}需要注意` : '该文件无特殊关注点',
    cochange_files: { high, medium },
    active_constraints,
    failed_attempts: [],
    recent_decisions,
  };
  cacheSet(key, result);
  return result;
}

export async function computeTopicIndex(projectRoot: string, topicOrFile: string): Promise<TopicIndex | null> {
  const key = `topic:${projectRoot}:${topicOrFile}`;
  const hit = cacheGet<TopicIndex | null>(key);
  if (hit !== undefined) return hit;

  const metas = await getAllCommitMetas(projectRoot);
  const pathLike = isPathLikeTopic(topicOrFile);
  const matchingCommits = metas.filter(m =>
    pathLike ? commitTouchesPath(m, topicOrFile) : commitMatchesTopicName(m, topicOrFile),
  );

  const entries: TopicEntry[] = [];

  for (const meta of matchingCommits) {
    entries.push({
      id: `commit-${meta.commit_hash}`,
      timestamp: meta.timestamp,
      type: 'milestone',
      summary: meta.intent.summary,
      commits: [meta.commit_hash],
      files: meta.impact.files_changed,
      detail_ref: meta.commit_hash,
    });
  }

  const sessionIds = await listSessions(projectRoot);
  for (const sid of sessionIds) {
    const session = await loadSession(projectRoot, sid);
    if (!session) continue;

    const sessionMatchPath =
      pathLike &&
      session.files_touched.some(ft => {
        const fn = normalizePath(ft.path);
        const needle = normalizePath(topicOrFile);
        return fn === needle || fn.endsWith(needle) || needle.endsWith(fn) || fn.includes(needle);
      });
    const sessionMatchTopic =
      !pathLike && inferTopics(session.files_touched.map(f => f.path)).includes(topicOrFile);

    if (!sessionMatchPath && !sessionMatchTopic) continue;

    for (let i = 0; i < session.decisions.length; i++) {
      const d = session.decisions[i]!;
      entries.push({
        id: `${sid}-decision-${i}`,
        timestamp: session.timestamp,
        type: 'decision',
        summary: d.decision,
        session_id: sid,
        commits: session.commits_produced,
        files: session.files_touched.map(f => f.path),
        detail_ref: `sessions/${sid}.json`,
      });
    }
  }

  entries.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  if (entries.length === 0) {
    cacheSet(key, null);
    return null;
  }

  const index: TopicIndex = {
    topic: topicOrFile,
    description: pathLike ? `与路径 ${topicOrFile} 相关的提交与会话` : `与「${topicOrFile}」相关的决策与变更`,
    entries,
  };
  cacheSet(key, index);
  return index;
}

export async function computeDetail(projectRoot: string, ref: string): Promise<SessionRecord | CommitMeta | null> {
  let r = ref.trim();
  if (r.startsWith('sessions/')) {
    r = r.replace('sessions/', '').replace('.json', '');
  }
  if (r.startsWith('commits/')) {
    r = r.replace('commits/', '').replace('.json', '');
  }

  const session = await loadSession(projectRoot, r);
  if (session) return session;

  const git = simpleGit(projectRoot);
  try {
    const full = await git.revparse([r]);
    const raw = await captureCommitByHash(projectRoot, full.trim());
    return enrichCommit(raw);
  } catch {
    return null;
  }
}
