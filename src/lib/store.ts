import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { getInspectorDir } from './config.js';
import type {
  CommitMeta,
  SessionRecord,
  Timeline,
  TopicIndex,
  ImpactGraph,
  BridgeMap,
} from './types.js';

export async function saveCommitMeta(projectRoot: string, meta: CommitMeta): Promise<void> {
  const dir = join(getInspectorDir(projectRoot), 'commits');
  await mkdir(dir, { recursive: true });
  const filePath = join(dir, `${meta.commit_hash}.json`);
  await writeFile(filePath, JSON.stringify(meta, null, 2) + '\n', 'utf-8');
}

export async function loadCommitMeta(projectRoot: string, commitHash: string): Promise<CommitMeta | null> {
  try {
    const filePath = join(getInspectorDir(projectRoot), 'commits', `${commitHash}.json`);
    const raw = await readFile(filePath, 'utf-8');
    return JSON.parse(raw) as CommitMeta;
  } catch {
    return null;
  }
}

export async function listCommitMetas(projectRoot: string): Promise<string[]> {
  try {
    const dir = join(getInspectorDir(projectRoot), 'commits');
    const files = await readdir(dir);
    return files
      .filter(f => f.endsWith('.json'))
      .map(f => f.replace('.json', ''));
  } catch {
    return [];
  }
}

export async function saveSession(projectRoot: string, session: SessionRecord): Promise<void> {
  const dir = join(getInspectorDir(projectRoot), 'sessions');
  await mkdir(dir, { recursive: true });
  const filePath = join(dir, `${session.session_id}.json`);
  await writeFile(filePath, JSON.stringify(session, null, 2) + '\n', 'utf-8');
}

export async function loadSession(projectRoot: string, sessionId: string): Promise<SessionRecord | null> {
  try {
    const filePath = join(getInspectorDir(projectRoot), 'sessions', `${sessionId}.json`);
    const raw = await readFile(filePath, 'utf-8');
    return JSON.parse(raw) as SessionRecord;
  } catch {
    return null;
  }
}

export async function listSessions(projectRoot: string): Promise<string[]> {
  try {
    const dir = join(getInspectorDir(projectRoot), 'sessions');
    const files = await readdir(dir);
    return files
      .filter(f => f.endsWith('.json'))
      .map(f => f.replace('.json', ''));
  } catch {
    return [];
  }
}

export async function loadTimeline(projectRoot: string): Promise<Timeline> {
  const filePath = join(getInspectorDir(projectRoot), 'index', 'timeline.json');
  const raw = await readFile(filePath, 'utf-8');
  return JSON.parse(raw) as Timeline;
}

export async function saveTimeline(projectRoot: string, timeline: Timeline): Promise<void> {
  const filePath = join(getInspectorDir(projectRoot), 'index', 'timeline.json');
  await writeFile(filePath, JSON.stringify(timeline, null, 2) + '\n', 'utf-8');
}

export async function loadTopicIndex(projectRoot: string, topic: string): Promise<TopicIndex | null> {
  try {
    const filePath = join(getInspectorDir(projectRoot), 'index', 'topics', `${topic}.json`);
    const raw = await readFile(filePath, 'utf-8');
    return JSON.parse(raw) as TopicIndex;
  } catch {
    return null;
  }
}

export async function saveTopicIndex(projectRoot: string, topic: TopicIndex): Promise<void> {
  const dir = join(getInspectorDir(projectRoot), 'index', 'topics');
  await mkdir(dir, { recursive: true });
  const filePath = join(dir, `${topic.topic}.json`);
  await writeFile(filePath, JSON.stringify(topic, null, 2) + '\n', 'utf-8');
}

export async function listTopics(projectRoot: string): Promise<string[]> {
  try {
    const dir = join(getInspectorDir(projectRoot), 'index', 'topics');
    const files = await readdir(dir);
    return files
      .filter(f => f.endsWith('.json'))
      .map(f => f.replace('.json', ''));
  } catch {
    return [];
  }
}

export async function loadImpactGraph(projectRoot: string): Promise<ImpactGraph> {
  const filePath = join(getInspectorDir(projectRoot), 'index', 'impact-graph.json');
  const raw = await readFile(filePath, 'utf-8');
  return JSON.parse(raw) as ImpactGraph;
}

export async function saveImpactGraph(projectRoot: string, graph: ImpactGraph): Promise<void> {
  const filePath = join(getInspectorDir(projectRoot), 'index', 'impact-graph.json');
  await writeFile(filePath, JSON.stringify(graph, null, 2) + '\n', 'utf-8');
}

export async function loadBridge(projectRoot: string): Promise<BridgeMap> {
  const filePath = join(getInspectorDir(projectRoot), 'index', 'bridge.json');
  const raw = await readFile(filePath, 'utf-8');
  return JSON.parse(raw) as BridgeMap;
}

export async function saveBridge(projectRoot: string, bridge: BridgeMap): Promise<void> {
  const filePath = join(getInspectorDir(projectRoot), 'index', 'bridge.json');
  await writeFile(filePath, JSON.stringify(bridge, null, 2) + '\n', 'utf-8');
}
