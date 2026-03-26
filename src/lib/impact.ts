import { loadImpactGraph, saveImpactGraph, loadCommitMeta, listCommitMetas } from './store.js';
import type { ImpactGraph, ImpactNode, ImpactQueryResult, CommitMeta } from './types.js';

export async function updateImpactGraph(
  projectRoot: string,
  newMeta: CommitMeta,
): Promise<void> {
  const graph = await loadImpactGraph(projectRoot);
  const now = new Date().toISOString();

  for (const file of newMeta.impact.files_changed) {
    if (!graph.nodes[file]) {
      graph.nodes[file] = {
        last_modified: now,
        total_changes: 0,
        cochange: {},
        constraints: [],
        decisions: [],
        failed_attempts: [],
      };
    }
    const node = graph.nodes[file];
    node.last_modified = now;
    node.total_changes += 1;

    for (const otherFile of newMeta.impact.files_changed) {
      if (otherFile === file) continue;
      if (!node.cochange[otherFile]) {
        node.cochange[otherFile] = { count: 0, rate: 0 };
      }
      node.cochange[otherFile].count += 1;
    }
  }

  graph.generated_at = now;
  await saveImpactGraph(projectRoot, graph);
}

export async function rebuildCochangeRates(projectRoot: string): Promise<void> {
  const graph = await loadImpactGraph(projectRoot);

  for (const [_file, node] of Object.entries(graph.nodes)) {
    if (node.total_changes === 0) continue;
    for (const [coFile, info] of Object.entries(node.cochange)) {
      info.rate = Math.round((info.count / node.total_changes) * 100) / 100;
    }
  }

  graph.generated_at = new Date().toISOString();
  await saveImpactGraph(projectRoot, graph);
}

export async function rebuildImpactGraph(projectRoot: string): Promise<void> {
  const commitHashes = await listCommitMetas(projectRoot);
  const emptyGraph: ImpactGraph = {
    generated_at: new Date().toISOString(),
    nodes: {},
    constraints: {},
  };
  await saveImpactGraph(projectRoot, emptyGraph);

  for (const hash of commitHashes) {
    const meta = await loadCommitMeta(projectRoot, hash);
    if (meta) {
      await updateImpactGraph(projectRoot, meta);
    }
  }

  await rebuildCochangeRates(projectRoot);
}

export async function queryImpact(
  projectRoot: string,
  filePath: string,
): Promise<ImpactQueryResult> {
  const graph = await loadImpactGraph(projectRoot);
  const node = graph.nodes[filePath];

  if (!node) {
    return {
      query: filePath,
      risk_level: 'low',
      summary: '该文件无历史记录',
      cochange_files: { high: [], medium: [] },
      active_constraints: [],
      failed_attempts: [],
      recent_decisions: [],
    };
  }

  const highCochange = Object.entries(node.cochange)
    .filter(([_, info]) => info.rate >= 0.7)
    .map(([file, info]) => ({ file, rate: info.rate, reason: `共变率 ${info.rate}` }));

  const mediumCochange = Object.entries(node.cochange)
    .filter(([_, info]) => info.rate >= 0.3 && info.rate < 0.7)
    .map(([file, info]) => ({ file, rate: info.rate, reason: `共变率 ${info.rate}` }));

  const constraints = node.constraints.map(id => {
    const info = graph.constraints[id];
    return {
      id,
      description: info?.description || id,
      source: info?.source_session || 'unknown',
    };
  });

  let riskLevel: 'low' | 'medium' | 'high' = 'low';
  if (highCochange.length > 0 || constraints.length > 0) riskLevel = 'medium';
  if (node.failed_attempts.length > 0) riskLevel = 'high';

  const parts: string[] = [];
  if (highCochange.length + mediumCochange.length > 0) {
    parts.push(`${highCochange.length + mediumCochange.length}个关联文件`);
  }
  if (constraints.length > 0) parts.push(`${constraints.length}个活跃约束`);
  if (node.failed_attempts.length > 0) parts.push(`${node.failed_attempts.length}条失败记忆`);

  return {
    query: filePath,
    risk_level: riskLevel,
    summary: parts.length > 0 ? `该文件有${parts.join('、')}需要注意` : '该文件无特殊关注点',
    cochange_files: { high: highCochange, medium: mediumCochange },
    active_constraints: constraints,
    failed_attempts: node.failed_attempts.map(id => ({
      id,
      summary: id,
      lesson: '',
      source: '',
    })),
    recent_decisions: node.decisions.map(id => ({
      summary: id,
      date: '',
      detail_ref: '',
    })),
  };
}
