import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { getInspectorDir, ensureSessionStorage } from './config.js';
import type { SessionRecord } from './types.js';

export async function saveSession(projectRoot: string, session: SessionRecord): Promise<void> {
  await ensureSessionStorage(projectRoot);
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
