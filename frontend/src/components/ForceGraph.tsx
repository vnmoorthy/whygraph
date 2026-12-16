import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import { kindColor, kindLabel, withAlpha } from '../lib/colors';
import { prefersReducedMotion, refMatches } from '../lib/format';
import type { GNode, Graph } from '../types';
import { useApp } from '../state';

type FGNode = GNode & { x?: number; y?: number; __hl?: boolean };
type FGLink = { source: string | FGNode; target: string | FGNode; label?: string };

const idOf = (v: string | FGNode | undefined): string => (typeof v === 'object' && v ? v.id : (v ?? ''));

export interface ForceGraphProps {
  graph: Graph;
  highlight?: string[];
  focusRef?: string | null;
  onNodeClick?: (n: GNode) => void;
  hiddenKinds?: Set<string>;
  compact?: boolean;
  className?: string;
}

/** Canvas force graph tuned for the dark glass UI: provenance-path nodes glow and pulse, particles flow on path edges. */
export default function ForceGraph({ graph, highlight, focusRef, onNodeClick, hiddenKinds, compact, className }: ForceGraphProps) {
  const wrap = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fg = useRef<any>(undefined);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<string | null>(null);
  const fitted = useRef(false);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const { theme } = useApp();
  const light = theme === 'light';
  useEffect(() => {
    fitted.current = false;
  }, [theme]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((s) => (Math.abs(s.w - width) > 1 || Math.abs(s.h - height) > 1 ? { w: Math.floor(width), h: Math.floor(height) } : s));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const hiddenKey = hiddenKinds ? [...hiddenKinds].sort().join(',') : '';
  const data = useMemo(() => {
    const nodes: FGNode[] = (graph.nodes ?? [])
      .filter((n) => !hiddenKinds || !hiddenKinds.has(String(n.type).toLowerCase()))
      .map((n) => ({ ...n }));
    const ids = new Set(nodes.map((n) => n.id));
    const links: FGLink[] = (graph.edges ?? [])
      .filter((e) => ids.has(e.source) && ids.has(e.target) && e.source !== e.target)
      .map((e) => ({ ...e }));
    return { nodes, links };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph, hiddenKey]);

  const hlRefs = highlight ?? graph.highlight ?? [];
  const hlKey = hlRefs.join('|');
  const hlSet = useMemo(() => {
    const s = new Set<string>();
    if (!hlRefs.length) return s;
    for (const n of data.nodes) {
      if (hlRefs.some((h) => h === n.id || refMatches(h, n.id, n.label))) s.add(n.id);
    }
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, hlKey]);

  const focusId = useMemo(() => {
    if (!focusRef) return null;
    const n = data.nodes.find((x) => x.id === focusRef) ?? data.nodes.find((x) => refMatches(focusRef, x.id, x.label));
    return n?.id ?? null;
  }, [focusRef, data]);

  const hasHl = hlSet.size > 0;
  const showAllLabels = data.nodes.length <= (compact ? 14 : 22);

  const ready = size.w > 0 && size.h > 0;
  useEffect(() => {
    fitted.current = false;
    const g = fg.current;
    if (!g || !ready) return;
    g.d3Force('charge')?.strength(compact ? -90 : -130);
    g.d3Force('link')?.distance(compact ? 38 : 54);
    g.d3ReheatSimulation?.();
    // Fit again once the layout has spread out, so the path is always framed.
    const pad = compact ? 26 : 44;
    const t1 = window.setTimeout(() => fg.current?.zoomToFit(400, pad), 700);
    const t2 = window.setTimeout(() => fg.current?.zoomToFit(400, pad), 1700);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [data, compact, ready, theme]);

  useEffect(() => {
    if (!focusId || !fg.current) return;
    const n = data.nodes.find((x) => x.id === focusId);
    if (n && n.x !== undefined && n.y !== undefined) {
      fg.current.centerAt(n.x, n.y, 500);
      fg.current.zoom(compact ? 2.6 : 3.2, 500);
    }
  }, [focusId, data, compact]);

  const paintNode = useCallback(
    (node: FGNode, ctx: CanvasRenderingContext2D, scale: number) => {
      if (node.x === undefined || node.y === undefined) return;
      const hl = hlSet.has(node.id);
      const focused = node.id === focusId;
      const hovered = node.id === hover;
      const color = node.quarantined || String(node.type) === 'quarantine' ? '#ef4444' : kindColor(node.type);
      const base = (compact ? 3.6 : 4.2) + Math.min(4, Math.max(0, (node.weight ?? 1) - 1) * 0.8);
      const r = hl || focused ? base + 1.6 : base;
      const dim = hasHl && !hl && !focused && !hovered;
      const t = reduced ? 0 : performance.now() / 1000;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.6 + (node.id.length % 7));

      ctx.save();
      if (hl || focused) {
        // halo
        const haloR = r + 4 + pulse * 3;
        const g = ctx.createRadialGradient(node.x, node.y, r * 0.6, node.x, node.y, haloR + 6);
        g.addColorStop(0, withAlpha(color, 0.45));
        g.addColorStop(1, withAlpha(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(node.x, node.y, haloR + 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = withAlpha(color, 0.35 + pulse * 0.35);
        ctx.lineWidth = 1 / scale + 0.4;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 2.5 + pulse * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = dim ? 0.28 : 1;
      ctx.shadowColor = color;
      ctx.shadowBlur = hl || focused || hovered ? (light ? 7 : 16) : light ? 0 : 6;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.2 / scale;
      ctx.strokeStyle = hl || focused ? (light ? 'rgba(15,23,42,0.7)' : 'rgba(255,255,255,0.85)') : light ? 'rgba(255,255,255,0.95)' : 'rgba(7,7,11,0.9)';
      ctx.stroke();
      if (String(node.type) === 'quarantine' || node.quarantined) {
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 1.4 / scale;
        ctx.beginPath();
        ctx.moveTo(node.x - r * 0.5, node.y - r * 0.5);
        ctx.lineTo(node.x + r * 0.5, node.y + r * 0.5);
        ctx.moveTo(node.x + r * 0.5, node.y - r * 0.5);
        ctx.lineTo(node.x - r * 0.5, node.y + r * 0.5);
        ctx.stroke();
      }

      const showLabel = hl || focused || hovered || (showAllLabels && !dim);
      if (showLabel) {
        const fs = Math.max(9 / scale, (compact ? 10 : 11) / scale);
        const text = (node.label || node.id).length > 34 ? `${(node.label || node.id).slice(0, 32)}…` : node.label || node.id;
        ctx.font = `${hl || focused ? 600 : 500} ${fs}px "Inter Variable", Inter, system-ui, sans-serif`;
        const w = ctx.measureText(text).width;
        const y = node.y + r + 4 / scale + fs * 0.85;
        ctx.globalAlpha = dim ? 0.4 : 1;
        ctx.fillStyle = light ? 'rgba(255,255,255,0.9)' : 'rgba(7,7,11,0.78)';
        const padX = 3 / scale;
        const padY = 2 / scale;
        ctx.beginPath();
        ctx.roundRect?.(node.x - w / 2 - padX, y - fs * 0.85 - padY, w + padX * 2, fs + padY * 2, 3 / scale);
        ctx.fill();
        ctx.fillStyle = light ? (hl || focused ? '#0f172a' : 'rgba(30,41,59,0.85)') : hl || focused ? '#fafafa' : 'rgba(228,228,231,0.82)';
        ctx.textAlign = 'center';
        ctx.fillText(text, node.x, y);
      }
      ctx.restore();
    },
    [hlSet, focusId, hover, hasHl, compact, reduced, showAllLabels, light],
  );

  const paintPointer = useCallback((node: FGNode, color: string, ctx: CanvasRenderingContext2D) => {
    if (node.x === undefined || node.y === undefined) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(node.x, node.y, 9, 0, Math.PI * 2);
    ctx.fill();
  }, []);

  const linkHl = useCallback((l: FGLink) => hlSet.has(idOf(l.source)) && hlSet.has(idOf(l.target)), [hlSet]);

  const paintLinkLabel = useCallback(
    (l: FGLink, ctx: CanvasRenderingContext2D, scale: number) => {
      if (!l.label || !linkHl(l)) return;
      const s = l.source as FGNode;
      const t = l.target as FGNode;
      if (s.x === undefined || t.x === undefined || s.y === undefined || t.y === undefined) return;
      const fs = 8.5 / scale;
      ctx.save();
      ctx.font = `500 ${fs}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.fillStyle = light ? 'rgba(109,40,217,0.9)' : 'rgba(196,181,253,0.85)';
      ctx.textAlign = 'center';
      ctx.fillText(l.label.toUpperCase(), (s.x + t.x) / 2, (s.y + t.y) / 2 - 2 / scale);
      ctx.restore();
    },
    [linkHl, light],
  );

  const handleClick = useCallback(
    (node: FGNode) => {
      if (fg.current && node.x !== undefined && node.y !== undefined) {
        fg.current.centerAt(node.x, node.y, 500);
        fg.current.zoom(compact ? 2.6 : 3.2, 500);
      }
      onNodeClick?.(node);
    },
    [onNodeClick, compact],
  );

  return (
    <div ref={wrap} className={className ?? 'h-full w-full'} style={{ cursor: hover ? 'pointer' : 'grab' }}>
      {size.w > 0 && size.h > 0 && (
        <ForceGraph2D
          key={theme}
          ref={fg}
          width={size.w}
          height={size.h}
          graphData={data}
          backgroundColor="rgba(0,0,0,0)"
          nodeId="id"
          nodeLabel={(n: FGNode) => `${kindLabel(n.type)} · ${n.label || n.id}`}
          nodeCanvasObject={paintNode}
          nodeCanvasObjectMode={() => 'replace'}
          nodePointerAreaPaint={paintPointer}
          linkColor={(l: FGLink) =>
            linkHl(l)
              ? light
                ? 'rgba(109,40,217,0.6)'
                : 'rgba(196,181,253,0.75)'
              : hasHl
                ? light
                  ? 'rgba(15,23,42,0.06)'
                  : 'rgba(255,255,255,0.05)'
                : light
                  ? 'rgba(15,23,42,0.16)'
                  : 'rgba(255,255,255,0.11)'
          }
          linkWidth={(l: FGLink) => (linkHl(l) ? 1.8 : 0.7)}
          linkDirectionalParticles={(l: FGLink) => (linkHl(l) && !reduced ? 3 : 0)}
          linkDirectionalParticleWidth={2.4}
          linkDirectionalParticleSpeed={0.0065}
          linkDirectionalParticleColor={() => (light ? '#7c3aed' : '#e9d5ff')}
          linkDirectionalArrowLength={(l: FGLink) => (linkHl(l) ? 4 : 0)}
          linkDirectionalArrowRelPos={0.88}
          linkDirectionalArrowColor={() => (light ? 'rgba(109,40,217,0.85)' : 'rgba(196,181,253,0.9)')}
          linkCanvasObjectMode={() => 'after'}
          linkCanvasObject={paintLinkLabel}
          onNodeHover={(n: FGNode | null) => setHover(n ? n.id : null)}
          onNodeClick={handleClick}
          cooldownTicks={compact ? 70 : 110}
          warmupTicks={compact ? 30 : 20}
          d3AlphaDecay={0.035}
          d3VelocityDecay={0.32}
          autoPauseRedraw={!hasHl && !focusId}
          onEngineStop={() => {
            if (!fitted.current && fg.current) {
              fitted.current = true;
              fg.current.zoomToFit(450, compact ? 22 : 40);
            }
          }}
          minZoom={0.4}
          maxZoom={8}
        />
      )}
    </div>
  );
}
