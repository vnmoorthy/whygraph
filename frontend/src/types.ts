// WhyGraph HTTP API contract, v1 table with the v2 changes applied on top.
// Backend: FastAPI on http://127.0.0.1:8787, every route under /api.

/** Known memory node kinds. The backend may emit others; the UI falls back to a neutral color. */
export type KnownNodeType =
  | 'incident'
  | 'decision'
  | 'review'
  | 'checkpoint'
  | 'security'
  | 'chat'
  | 'code'
  | 'person'
  | 'concept'
  | 'document'
  | 'correction'
  | 'build'
  | 'distractor'
  | 'fact'
  | 'attempt'
  | 'symbol'
  | 'quarantine';
// `string & {}` keeps autocomplete for known kinds while accepting new ones.
export type NodeType = KnownNodeType | (string & {});

export type RecallMode = 'off' | 'vector' | 'graph';
export type Provenance = 'real' | 'sample';
export type RepoId = 'acme-pay' | 'whygraph';

export interface GNode {
  id: string;
  label: string;
  type: NodeType;
  dataset?: string;
  weight?: number;
  provenance?: Provenance;
  quarantined?: boolean;
}
export interface GEdge {
  source: string;
  target: string;
  label?: string;
}
export interface Graph {
  nodes: GNode[];
  edges: GEdge[];
  /** ids on the provenance path of an answer */
  highlight?: string[];
}

export interface Citation {
  id: string;
  kind: NodeType;
  title: string;
  snippet: string;
  path?: string;
  date?: string;
  provenance?: Provenance;
}

export type TraceOp = 'recall' | 'remember' | 'improve' | 'forget' | 'llm' | 'guard' | 'route' | (string & {});
export interface TraceStep {
  op: TraceOp;
  label: string;
  detail?: string;
  ms: number;
  dataset?: string;
  query?: string;
  nodes?: string[];
  writes?: string[];
  model?: string;
}

export interface Superseded {
  old: string;
  new: string;
  since?: string;
  ref?: string;
}

/** Code-map blast radius from Entire Graph, attached to /why and /check responses. */
export interface ImpactRef {
  name?: string;
  kind?: string;
  relation?: string;
  location?: string;
  path?: string;
  file?: string;
  count?: number;
}
export interface Impact {
  available: boolean;
  tool?: string;
  symbol?: string;
  kind?: string;
  location?: string;
  callers?: ImpactRef[];
  callees?: ImpactRef[];
  types?: ImpactRef[];
  co_change?: (ImpactRef | string)[];
  commit?: string;
  ms?: number;
}

export interface Answer {
  answer: string;
  impact?: Impact;
  citations: Citation[];
  graph: Graph;
  trace: TraceStep[];
  memory?: boolean;
  mode?: RecallMode;
  session_id: string;
  latency_ms: number;
  confidence?: 'high' | 'medium' | 'low';
  superseded?: Superseded[];
  empty?: boolean;
}

export type MemoryOp = 'remember' | 'recall' | 'improve' | 'forget' | (string & {});
export interface MemoryEvent {
  ts: string;
  op: MemoryOp;
  summary: string;
  detail?: string;
}

export interface Health {
  ok: boolean;
  /** false until an LLM key (e.g. NOVITA_API_KEY) is configured; answer endpoints then return 503 */
  llm_configured?: boolean;
  seeded_at?: string | null;
  reseeding?: boolean;
  vector_top_k?: number;
  provider?: { llm?: string; embedding?: string };
  memory?: { nodes: number; edges: number; datasets?: { name: string; docs: number }[] };
  checkpoints?: number;
  seeded?: boolean;
  data_dir?: string;
  model?: string;
}

export interface RepoFileEntry {
  path: string;
  lines: number;
  memories: number;
}
export interface RepoTree {
  repo: string;
  files: RepoFileEntry[];
}

export interface Annotation {
  line: number;
  kind: NodeType;
  label: string;
  ref: string;
}
export interface RepoFile {
  path: string;
  language: string;
  content: string;
  annotations: Annotation[];
}

export interface WhyRequest {
  file: string;
  line: number;
  line_end?: number;
  question?: string;
  session_id: string;
  mode: RecallMode;
  /** Extra field: which repo tab the line came from. Ignored by servers that don't need it. */
  repo?: RepoId;
}
export interface AskRequest {
  question: string;
  session_id: string;
  mode: RecallMode;
  scope?: 'repo' | 'build';
  repo?: RepoId;
}

export type Verdict = 'STOP' | 'CAUTION' | 'CLEAR';
export interface Evidence {
  quote: string;
  source: string;
  checkpoint_id?: string;
  trust: 'high' | 'medium' | 'low';
  provenance?: Provenance;
}
export interface CheckResult {
  impact?: Impact;
  verdict: Verdict;
  summary: string;
  evidence: Evidence[];
  graph?: Graph;
  trace?: TraceStep[];
  latency_ms?: number;
}

export interface CorrectResult {
  ok: boolean;
  event: MemoryEvent;
  fact: { id: string; text: string; supersedes?: string };
}

export interface ForgetProbe {
  mode: 'graph' | 'vector' | 'ask' | (string & {});
  query: string;
  hits: number;
  sample?: string;
}
export interface ForgetResult {
  ok: boolean;
  removed: number | boolean | string[];
  probes: ForgetProbe[];
  verified_gone: boolean;
  event?: MemoryEvent;
}

export interface SourceDoc {
  ref: string;
  title: string;
  kind: NodeType;
  date?: string;
  forgotten?: boolean;
  provenance?: Provenance;
}
export interface MemorySources {
  datasets: { name: string; docs: SourceDoc[] }[];
}

export interface Checkpoint {
  id: string;
  title: string;
  intent?: string;
  date?: string;
  files?: string[];
  decision?: boolean;
  source?: 'entire' | 'sample';
  provenance?: Provenance;
  tried?: string;
  learned?: string;
  changed?: string;
}

export interface ArmResult {
  hit: boolean;
  answer: string;
  cited: string[];
  ms: number;
  context_tokens?: number;
}
export interface ArmSummary {
  hits: number;
  multihop_hits: number;
  multihop_total: number;
  median_ms: number;
}
export interface BenchResult {
  ran_at?: string;
  n: number;
  arms: RecallMode[];
  results: {
    id: string;
    type: string;
    question: string;
    arms: Partial<Record<RecallMode, ArmResult>>;
  }[];
  summary: Partial<Record<RecallMode, ArmSummary>>;
}

export interface QuarantineItem {
  id: string;
  title: string;
  reason: string;
  text: string;
}

export interface IngestResult {
  ok?: boolean;
  status?: string;
  quarantined?: boolean;
  reason?: string;
  id?: string;
  event?: MemoryEvent;
}
