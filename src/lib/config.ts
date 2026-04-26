import { access, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const INSPECTOR_DIR = '.inspector';

export function getInspectorDir(projectRoot: string): string {
  return join(projectRoot, INSPECTOR_DIR);
}

/** Creates `.inspector/sessions/` and a minimal `.inspector/.gitignore` (hook.log) for optional local hooks. */
export async function ensureSessionStorage(projectRoot: string): Promise<void> {
  const base = getInspectorDir(projectRoot);
  const sessionsDir = join(base, 'sessions');
  await mkdir(sessionsDir, { recursive: true });
  const ignorePath = join(base, '.gitignore');
  try {
    await access(ignorePath);
  } catch {
    await writeFile(ignorePath, 'hook.log\n', 'utf-8');
  }
}
