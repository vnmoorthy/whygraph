import type { MemoryOp, NodeType, RecallMode, TraceOp } from '../types';

/** One semantic color per memory kind, used by chips, gutter dots, graph nodes and the legend. */
export const KIND_COLOR: Record<string, string> = {
  incident: '#fb7185',
  decision: '#a78bfa',
  review: '#38bdf8',
  checkpoint: '#fbbf24',
  attempt: '#fbbf24',
  security: '#34d399',
  chat: '#94a3b8',
  code: '#22d3ee',
  symbol: '#22d3ee',
  person: '#a1a1aa',
  concept: '#818cf8',
  document: '#cbd5e1',
  correction: '#f472b6',
  fact: '#f472b6',
  build: '#fb923c',
  distractor: '#64748b',
  quarantine: '#ef4444',
};

export const KIND_LABEL: Record<string, string> = {
  incident: 'Incident',
  decision: 'Decision',
  review: 'Review',
  checkpoint: 'Entire checkpoint',
  attempt: 'Attempt',
  security: 'Snyk',
  chat: 'Chat',
  code: 'Code',
  symbol: 'Symbol',
  person: 'Person',
  concept: 'Concept',
  document: 'Document',
  correction: 'Correction',
  fact: 'Fact',
  build: 'Build',
  distractor: 'Distractor',
  quarantine: 'Quarantined',
};

export const LEGEND_KINDS = ['incident', 'decision', 'review', 'checkpoint', 'security', 'chat', 'code', 'concept', 'correction', 'build'];

export function kindColor(kind: NodeType | undefined): string {
  if (!kind) return '#a1a1aa';
  return KIND_COLOR[kind.toLowerCase()] ?? '#a1a1aa';
}

export function kindLabel(kind: NodeType | undefined): string {
  if (!kind) return 'Memory';
  return KIND_LABEL[kind.toLowerCase()] ?? kind.charAt(0).toUpperCase() + kind.slice(1);
}

/** Infer a kind from a ref id when the backend didn't send one (e.g. "INC-214", "ADR-007", "cp-7f3e"). */
export function kindFromRef(ref: string): NodeType {
  const r = ref.toUpperCase();
  if (r.startsWith('INC-')) return 'incident';
  if (r.startsWith('ADR-')) return 'decision';
  if (r.startsWith('PR-')) return 'review';
  if (r.startsWith('CP-') || /^[0-9A-F]{8,}$/.test(r)) return 'checkpoint';
  if (r.startsWith('SNYK') || r.startsWith('CWE')) return 'security';
  if (r.startsWith('FACT') || r.startsWith('CORR')) return 'correction';
  return 'document';
}

export const OP_COLOR: Record<string, string> = {
  remember: '#a78bfa',
  recall: '#22d3ee',
  improve: '#f472b6',
  forget: '#fb7185',
  llm: '#e4e4e7',
  guard: '#34d399',
  route: '#fbbf24',
};
export function opColor(op: TraceOp | MemoryOp): string {
  return OP_COLOR[op] ?? '#a1a1aa';
}

export const MODE_META: Record<RecallMode, { label: string; color: string; hint: string }> = {
  off: { label: 'Off', color: '#a1a1aa', hint: 'No memory. The LLM sees only the code and the question.' },
  vector: { label: 'Vector', color: '#38bdf8', hint: 'Cognee chunk recall, k = 5.' },
  graph: { label: 'Graph', color: '#a78bfa', hint: 'Cognee graph completion plus supersession closure.' },
};

export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
