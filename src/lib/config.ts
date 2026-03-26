import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join } from 'node:path';
import type { InspectorConfig } from './types.js';

const INSPECTOR_DIR = '.inspector';
const CONFIG_FILE = 'config.json';

export function getInspectorDir(projectRoot: string): string {
  return join(projectRoot, INSPECTOR_DIR);
}

export async function isInitialized(projectRoot: string): Promise<boolean> {
  try {
    await access(join(getInspectorDir(projectRoot), CONFIG_FILE));
    return true;
  } catch {
    return false;
  }
}

export async function loadConfig(projectRoot: string): Promise<InspectorConfig> {
  const configPath = join(getInspectorDir(projectRoot), CONFIG_FILE);
  const raw = await readFile(configPath, 'utf-8');
  return JSON.parse(raw) as InspectorConfig;
}

export async function saveConfig(projectRoot: string, config: InspectorConfig): Promise<void> {
  const inspectorDir = getInspectorDir(projectRoot);
  await mkdir(inspectorDir, { recursive: true });
  const configPath = join(inspectorDir, CONFIG_FILE);
  await writeFile(configPath, JSON.stringify(config, null, 2) + '\n', 'utf-8');
}

export async function initializeInspectorDir(projectRoot: string, projectName: string): Promise<InspectorConfig> {
  const inspectorDir = getInspectorDir(projectRoot);

  const dirs = [
    inspectorDir,
    join(inspectorDir, 'commits'),
    join(inspectorDir, 'sessions'),
    join(inspectorDir, 'index'),
    join(inspectorDir, 'index', 'topics'),
  ];

  for (const dir of dirs) {
    await mkdir(dir, { recursive: true });
  }

  const config: InspectorConfig = {
    version: '0.1.0',
    project_name: projectName,
    created_at: new Date().toISOString(),
  };

  await saveConfig(projectRoot, config);

  const emptyTimeline = {
    project: projectName,
    generated_at: new Date().toISOString(),
    total_sessions: 0,
    total_commits: 0,
    timeline: [],
    active_constraints: [],
  };
  await writeFile(
    join(inspectorDir, 'index', 'timeline.json'),
    JSON.stringify(emptyTimeline, null, 2) + '\n',
    'utf-8',
  );

  const emptyBridge = {
    commit_to_sessions: {},
    session_to_commits: {},
  };
  await writeFile(
    join(inspectorDir, 'index', 'bridge.json'),
    JSON.stringify(emptyBridge, null, 2) + '\n',
    'utf-8',
  );

  const emptyImpactGraph = {
    generated_at: new Date().toISOString(),
    nodes: {},
    constraints: {},
  };
  await writeFile(
    join(inspectorDir, 'index', 'impact-graph.json'),
    JSON.stringify(emptyImpactGraph, null, 2) + '\n',
    'utf-8',
  );

  return config;
}
