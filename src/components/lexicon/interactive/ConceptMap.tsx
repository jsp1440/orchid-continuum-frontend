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
    <section aria-labelledby={`set-${set.id}`} className="rounded-sm border border-stone-200 bg-white p-4 sm:p-5">
      <h3 id={`set-${set.id}`} className="font-serif text-xl text-stone-900" style={{ fontFamily: 'Georgia, serif' }}>{set.title}</h3>
      <p className="mt-1 text-[14px] text-stone-600">{set.lead}</p>
      <div className="relative mt-3 h-[270px] w-full">
        <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {set.edges.map((item, i) => { const a = at(item.from); const b = at(item.to); return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={i === picked ? '#6B3FA0' : '#A8A29E'} strokeWidth={i === picked ? 3 : 1.5} vectorEffect="non-scaling-stroke" />; })}
        </svg>
        {set.edges.map((item, i) => { const a = at(item.from); const b = at(item.to); return (
          <button key={i} type="button" onClick={() => setPicked(i)} aria-pressed={i === picked} aria-label={`${labelFor(item.from)} ${item.verb} ${labelFor(item.to)}`}
            className={`absolute flex h-11 -translate-x-1/2 -translate-y-1/2 items-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6B3FA0]`} style={{ left: `${(a.x + b.x) / 2}%`, top: `${(a.y + b.y) / 2}%` }}>
            <span className={`rounded-full border px-2.5 py-0.5 text-[13px] ${i === picked ? 'border-[#6B3FA0] bg-[#6B3FA0] text-white' : 'border-stone-300 bg-white text-stone-700'}`}>{item.verb}</span>
          </button>
        ); })}
        {set.nodes.map((node) => (
          <button key={node.slug} type="button" onClick={() => onSelect(node.slug)} aria-current={node.slug === activeSlug ? 'page' : undefined}
            className={`absolute min-h-[48px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 px-3 text-[14px] font-semibold sm:px-5 sm:text-[16px] ${node.slug === activeSlug ? 'border-[#241534] bg-[#241534] text-white' : 'border-[#4A7C59] bg-[#F1F6F2] text-[#24452F]'} ${FOCUS}`} style={{ left: `${node.x}%`, top: `${node.y}%` }}>{labelFor(node.slug)}</button>
        ))}
      </div>
      {edge ? (
        <div aria-live="polite" className="mt-3 border-t border-stone-200 pt-3">
          <p className="text-[15px] leading-relaxed text-stone-800"><strong>{labelFor(edge.from)} {edge.verb} {labelFor(edge.to).toLocaleLowerCase()}.</strong> <SciText text={edge.explanation} /></p>
          <div className="mt-1"><Citations refs={edge.evidence} onCite={onCite} /></div>
        </div>
      ) : null}
    </section>
  );
};
