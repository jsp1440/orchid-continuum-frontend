import React, { useEffect, useState } from 'react';
import type { ConceptSet } from '@/data/lexiconInteractive';
import { Citations, FOCUS, SciText } from './TermText';

/** A set of terms as a small tappable map. Works for any number of nodes and links. */
export const ConceptMap: React.FC<{
  set: ConceptSet; activeSlug?: string; labelFor: (slug: string) => string; onSelect: (slug: string) => void; onCite: (sourceId: string) => void;
}> = ({ set, activeSlug, labelFor, onSelect, onCite }) => {
  const [picked, setPicked] = useState(0);
  // Start on a link that involves the open term.
  useEffect(() => { setPicked(Math.max(0, set.edges.findIndex((item) => item.from === activeSlug || item.to === activeSlug))); }, [set, activeSlug]);
  const at = (slug: string) => set.nodes.find((node) => node.slug === slug) ?? { x: 50, y: 50 };
  const edge = set.edges[picked];
  return (
    <section aria-labelledby={`set-${set.id}`} className="rounded-sm border border-lex-line bg-lex-surface p-4 sm:p-5">
      <h3 id={`set-${set.id}`} className="font-serif text-xl text-lex-strong" style={{ fontFamily: 'Georgia, serif' }}>{set.title}</h3>
      <p className="mt-1 text-[0.875rem] text-lex-muted">{set.lead}</p>
      <div className="relative mt-3 h-[270px] w-full">
        <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {set.edges.map((item, i) => { const a = at(item.from); const b = at(item.to); return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={i === picked ? 'hsl(var(--lex-link))' : 'hsl(var(--lex-faint))'} strokeWidth={i === picked ? 3 : 1.5} vectorEffect="non-scaling-stroke" />; })}
        </svg>
        {set.edges.map((item, i) => { const a = at(item.from); const b = at(item.to); return (
          <button key={i} type="button" onClick={() => setPicked(i)} aria-pressed={i === picked} aria-label={`${labelFor(item.from)} ${item.verb} ${labelFor(item.to)}`}
            className={`absolute flex h-11 -translate-x-1/2 -translate-y-1/2 items-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-lex-link`} style={{ left: `${(a.x + b.x) / 2}%`, top: `${(a.y + b.y) / 2}%` }}>
            <span className={`rounded-full border px-2.5 py-0.5 text-[0.8125rem] ${i === picked ? 'border-lex-link bg-lex-accent text-white' : 'border-lex-line-strong bg-lex-surface text-lex-body'}`}>{item.verb}</span>
          </button>
        ); })}
        {set.nodes.map((node) => (
          <button key={node.slug} type="button" onClick={() => onSelect(node.slug)} aria-current={node.slug === activeSlug ? 'page' : undefined}
            className={`absolute min-h-[48px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 px-3 text-[0.875rem] font-semibold sm:px-5 sm:text-[1rem] ${node.slug === activeSlug ? 'border-[#241534] bg-[#241534] text-white dark:border-[#D8B7F5] dark:bg-[#D8B7F5] dark:text-[#241534]' : 'border-lex-eyebrow bg-[#F1F6F2] text-[#24452F] dark:bg-lex-soft dark:text-lex-evidence'} ${FOCUS}`} style={{ left: `${node.x}%`, top: `${node.y}%` }}>{labelFor(node.slug)}</button>
        ))}
      </div>
      {edge ? (
        <div aria-live="polite" className="mt-3 border-t border-lex-line pt-3">
          <p className="text-[0.9375rem] leading-relaxed text-lex-ink"><strong>{labelFor(edge.from)} {edge.verb} {labelFor(edge.to).toLocaleLowerCase()}.</strong> <SciText text={edge.explanation} /></p>
          <div className="mt-1"><Citations refs={edge.evidence} onCite={onCite} /></div>
        </div>
      ) : null}
    </section>
  );
};
