export interface InspectorConfig {
  version: string;
  project_name: string;
  created_at: string;
  llm?: {
    provider: string;
    model: string;
    api_key_env: string;
  };
}

export interface CommitMeta {
  commit_hash: string;
  timestamp: string;
  session_id?: string;
  message: string;
  intent: {
    summary: string;
    motivation?: string;
    category: 'feature' | 'fix' | 'refactor' | 'docs' | 'test' | 'chore';
  };
  impact: {
    files_changed: string[];
    cochange_candidates: string[];
    constraints_applied: string[];
  };
  context_refs: {
    decisions: string[];
    related_commits: string[];
    failed_attempts: string[];
  };
}

export interface SessionRecord {
  session_id: string;
  timestamp: string;
  duration_minutes?: number;
  intent: {
    summary: string;
    motivation?: string;
  };
  decisions: Decision[];
  constraints_discovered: string[];
  files_touched: FileTouched[];
  commits_produced: string[];
}

export interface Decision {
  decision: string;
  rationale?: string;
  alternatives_considered?: string[];
  rejection_reasons?: string[];
}

export interface FileTouched {
  path: string;
  change_type: 'new_file' | 'major_refactor' | 'minor_update' | 'deleted';
}

export interface TimelineEntry {
  period: string;
  summary: string;
  key_decisions: number;
  commits: number;
  topics: string[];
}

export interface Timeline {
  project: string;
  generated_at: string;
  total_sessions: number;
  total_commits: number;
  timeline: TimelineEntry[];
  active_constraints: string[];
}

export interface TopicEntry {
  id: string;
  timestamp: string;
  type: 'decision' | 'failed_attempt' | 'constraint' | 'milestone';
  summary: string;
  session_id?: string;
  commits: string[];
  files: string[];
  detail_ref: string;
}

export interface TopicIndex {
  topic: string;
  description: string;
  entries: TopicEntry[];
}

export interface CochangeInfo {
  count: number;
  rate: number;
}

export interface ImpactNode {
  last_modified: string;
  total_changes: number;
  cochange: Record<string, CochangeInfo>;
  constraints: string[];
  decisions: string[];
  failed_attempts: string[];
}

export interface ConstraintInfo {
  description: string;
  source_session: string;
  affected_files: string[];
}

export interface ImpactGraph {
  generated_at: string;
  nodes: Record<string, ImpactNode>;
  constraints: Record<string, ConstraintInfo>;
}

export interface BridgeMap {
  commit_to_sessions: Record<string, string[]>;
  session_to_commits: Record<string, string[]>;
}

export interface ImpactQueryResult {
  query: string;
  risk_level: 'low' | 'medium' | 'high';
  summary: string;
  cochange_files: {
    high: CochangeFileEntry[];
    medium: CochangeFileEntry[];
  };
  active_constraints: ActiveConstraintEntry[];
  failed_attempts: FailedAttemptEntry[];
  recent_decisions: RecentDecisionEntry[];
}

export interface CochangeFileEntry {
  file: string;
  rate: number;
  reason: string;
}

export interface ActiveConstraintEntry {
  id: string;
  description: string;
  source: string;
}

export interface FailedAttemptEntry {
  id: string;
  summary: string;
  lesson: string;
  source: string;
}

export interface RecentDecisionEntry {
  summary: string;
  date: string;
  detail_ref: string;
}
