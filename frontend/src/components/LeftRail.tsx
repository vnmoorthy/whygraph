import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronRight, Eraser, FileCode2, FolderClosed, Library } from 'lucide-react';
import { api, errorMessage, isAbort } from '../api';
import { kindColor, kindLabel } from '../lib/colors';
import { useApp } from '../state';
import type { MemorySources, RepoTree } from '../types';
import { ErrorState, SectionLabel, cx } from './ui';

export default function LeftRail() {
  const { repo, file, setFile, memoryVersion, openForget } = useApp();
  const [tree, setTree] = useState<RepoTree | null>(null);
  const [treeErr, setTreeErr] = useState<string | null>(null);
  const [sources, setSources] = useState<MemorySources | null>(null);
  const [srcErr, setSrcErr] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set(['distractors']));

  useEffect(() => {
    const c = new AbortController();
    setTree(null);
    setTreeErr(null);
    api
      .tree(repo, c.signal)
      .then((t) => {
        setTree({ ...t, files: Array.isArray(t.files) ? t.files : [] });
        if (!file && t.files?.length) setFile(t.files[0].path);
      })
      .catch((e) => !isAbort(e) && setTreeErr(errorMessage(e)));
    return () => c.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, reload]);

  useEffect(() => {
    const c = new AbortController();
    api
      .sources(c.signal)
      .then((s) => {
        setSources({ datasets: Array.isArray(s.datasets) ? s.datasets : [] });
        setSrcErr(null);
      })
      .catch((e) => !isAbort(e) && setSrcErr(errorMessage(e)));
    return () => c.abort();
  }, [memoryVersion, reload]);

  const groups = useMemo(() => {
    const m = new Map<string, RepoTree['files']>();
    for (const f of tree?.files ?? []) {
      const i = f.path.lastIndexOf('/');
      const dir = i >= 0 ? f.path.slice(0, i) : '';
      m.set(dir, [...(m.get(dir) ?? []), f]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [tree]);

  return (
    <aside className="glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl" aria-label="Files and memory sources">
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-3">
        <SectionLabel right={tree && <span className="font-mono text-[10px] text-zinc-600">{tree.files.length}</span>}>Files</SectionLabel>
        {treeErr && <ErrorState compact message={treeErr} onRetry={() => setReload((r) => r + 1)} />}
        {!tree && !treeErr && (
          <div className="space-y-2 py-1">
            {[70, 55, 80, 60, 45].map((w, i) => (
              <div key={i} className="skeleton h-3.5" style={{ width: `${w}%` }} />
            ))}
          </div>
        )}
        {tree && tree.files.length === 0 && <div className="px-1 py-2 text-[12px] text-zinc-500">No files in this repo.</div>}
        <div className="space-y-2">
          {groups.map(([dir, files]) => (
            <div key={dir}>
              {dir && (
                <div className="flex items-center gap-1.5 px-1 py-0.5 font-mono text-[11px] text-zinc-500">
                  <FolderClosed size={12} className="text-zinc-600" /> {dir}/
                </div>
              )}
              {files.map((f) => {
                const name = f.path.slice(f.path.lastIndexOf('/') + 1);
                const active = f.path === file;
                return (
                  <button
                    key={f.path}
                    onClick={() => setFile(f.path)}
                    className={cx(
                      'group relative flex w-full items-center gap-2 rounded-lg py-1 pr-2 text-left transition-colors',
                      dir ? 'pl-5' : 'pl-1.5',
                      active ? 'bg-white/[0.07] text-zinc-100' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200',
                    )}
                  >
                    {active && <motion.span layoutId="file-active" className="absolute inset-y-1 left-0 w-[2px] rounded-full bg-[var(--accent)]" />}
                    <FileCode2 size={13} className={active ? 'text-cyan-300' : 'text-zinc-600'} />
                    <span className="min-w-0 flex-1 truncate font-mono text-[12px]">{name}</span>
                    {f.memories > 0 && (
                      <span className="rounded-md bg-violet-400/12 px-1.5 font-mono text-[10px] leading-[16px] text-violet-200 ring-1 ring-violet-300/20">
                        {f.memories}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="mt-5">
          <SectionLabel right={<Library size={12} className="text-zinc-600" />}>Memory sources</SectionLabel>
          {srcErr && !sources && <div className="px-1 text-[11.5px] text-zinc-500">Sources unavailable while the API is offline.</div>}
          {!sources && !srcErr && (
            <div className="space-y-2 py-1">
              {[60, 75, 50].map((w, i) => (
                <div key={i} className="skeleton h-3.5" style={{ width: `${w}%` }} />
              ))}
            </div>
          )}
          {sources && sources.datasets.length === 0 && <div className="px-1 text-[12px] text-zinc-500">Memory is empty. Seed the sample data.</div>}
          <div className="space-y-1.5">
            {sources?.datasets.map((ds) => {
              const open = !collapsed.has(ds.name);
              const col = kindColor(ds.docs[0]?.kind);
              return (
                <div key={ds.name}>
                  <button
                    onClick={() =>
                      setCollapsed((s) => {
                        const n = new Set(s);
                        if (n.has(ds.name)) n.delete(ds.name);
                        else n.add(ds.name);
                        return n;
                      })
                    }
                    className="flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-left text-[11.5px] font-medium text-zinc-400 hover:text-zinc-200"
                  >
                    <ChevronRight size={12} className={cx('text-zinc-600 transition-transform', open && 'rotate-90')} />
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: col, boxShadow: `0 0 6px ${col}` }} />
                    <span className="flex-1 truncate">{ds.name}</span>
                    <span className="font-mono text-[10px] text-zinc-600">{ds.docs.length}</span>
                  </button>
                  {open && (
                    <div className="ml-3 border-l border-white/[0.06] pl-2">
                      {ds.docs.map((d) => (
                        <div
                          key={d.ref}
                          className="group flex items-center gap-1.5 rounded-md px-1 py-[3px] hover:bg-white/[0.03]"
                          title={`${kindLabel(d.kind)} · ${d.title}`}
                        >
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: d.forgotten ? '#52525b' : kindColor(d.kind) }} />
                          <span className={cx('shrink-0 font-mono text-[10.5px]', d.forgotten ? 'text-zinc-600 line-through' : 'text-zinc-300')}>{d.ref}</span>
                          <span className={cx('min-w-0 flex-1 truncate text-[11px]', d.forgotten ? 'text-zinc-600 line-through' : 'text-zinc-500')}>{d.title}</span>
                          {d.forgotten ? (
                            <span className="rounded bg-rose-500/10 px-1 font-mono text-[9px] uppercase text-rose-300/80">forgotten</span>
                          ) : (
                            <button
                              aria-label={`Forget ${d.ref}`}
                              onClick={() => openForget(d.ref)}
                              className="hidden rounded p-0.5 text-zinc-600 hover:text-rose-300 group-hover:block"
                            >
                              <Eraser size={11} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}
