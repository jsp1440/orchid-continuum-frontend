import React, { useMemo } from 'react';
import type { LexiconEntry } from '@/data/types';
import { getConcept, isPrototypeTerm, matchesQuery } from '@/lib/lexiconInteractive';
import { SearchField } from '../LexiconBrowser';
import { FOCUS } from './TermText';

export const TermIndexPanel: React.FC<{
  entries: LexiconEntry[]; activeSlug?: string; query: string; onQuery: (query: string) => void;
  onlyInteractive: boolean; onOnlyInteractive: (value: boolean) => void; onSelect: (slug: string) => void; idPrefix: string;
}> = ({ entries, activeSlug, query, onQuery, onlyInteractive, onOnlyInteractive, onSelect, idPrefix }) => {
  const shown = useMemo(
    () => entries.filter((entry) => matchesQuery(entry, query) && (!onlyInteractive || getConcept(entry.slug))),
    [entries, query, onlyInteractive],
  );
  return (
    <div className="flex h-full min-h-0 flex-col">
      <SearchField id={`${idPrefix}-search`} value={query} onChange={onQuery} placeholder="Search terms…" large />
      <label className="mt-2 flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-stone-700">
        <input type="checkbox" checked={onlyInteractive} onChange={(event) => onOnlyInteractive(event.target.checked)} className="h-5 w-5 accent-[#6B3FA0]" />
        Only terms with interactive material
      </label>
      <p role="status" className="pb-2 text-[13px] text-stone-500">{shown.length} of {entries.length} terms</p>
      <nav aria-label="Terms" className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-sm border border-stone-200 bg-white">
        <ul>
          {shown.map((entry) => {
            const active = entry.slug === activeSlug;
            return (
              <li key={entry.slug} className="border-b border-stone-100 last:border-b-0">
                <button type="button" onClick={() => onSelect(entry.slug)} aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-3 px-3 py-2 text-left text-[15px] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#6B3FA0] ${active ? 'bg-[#6B3FA0] font-semibold text-white' : 'text-stone-800 hover:bg-stone-50'}`}>
                  <span>{entry.preferred_term}{isPrototypeTerm(entry) ? <span className={`block text-xs font-normal ${active ? 'text-white/85' : 'text-stone-500'}`}>Prototype draft term</span> : null}</span>
                  {getConcept(entry.slug) ? <span className={`flex-none rounded-full px-2 py-0.5 text-[11px] font-medium ${active ? 'bg-white/20 text-white' : 'bg-[#4A7C59]/10 text-[#2F5A3D]'}`}>Interactive</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
        {!shown.length ? (
          <div className="p-4 text-sm text-stone-600">
            <p>No term matches.</p>
            <button type="button" onClick={() => { onQuery(''); onOnlyInteractive(false); }} className={`mt-2 min-h-[44px] font-medium text-[#6B3FA0] underline ${FOCUS}`}>Clear search</button>
          </div>
        ) : null}
      </nav>
    </div>
  );
};
