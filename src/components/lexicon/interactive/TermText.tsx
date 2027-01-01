import React from 'react';
import { interactiveReference, SCIENTIFIC_NAME, type EvidenceRef } from '@/data/lexiconInteractive';
import { linkTerms, type TermIndex } from '@/lib/lexiconInteractive';

export const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-lex-link focus-visible:ring-offset-2 focus-visible:ring-offset-lex-paper';

/** Prose with scientific names in italics. */
export const SciText: React.FC<{ text: string }> = ({ text }) => {
  const names = text.match(SCIENTIFIC_NAME) ?? [];
  return <>{text.split(SCIENTIFIC_NAME).map((part, i) => <React.Fragment key={i}>{part}{names[i] ? <em>{names[i]}</em> : null}</React.Fragment>)}</>;
};

/** Prose with every known Lexicon term turned into a link the first time it appears. */
export const TermText: React.FC<{ text: string; index: TermIndex; currentSlug?: string; onSelect: (slug: string) => void }> = ({ text, index, currentSlug, onSelect }) => (
  <>
    {linkTerms(text, index, currentSlug).map((part, i) => part.slug ? (
      <button key={i} type="button" onClick={() => onSelect(part.slug!)} className={`inline rounded-sm font-medium text-lex-link underline decoration-lex-link/40 underline-offset-[3px] ${FOCUS}`}>{part.text}</button>
    ) : <SciText key={i} text={part.text} />)}
  </>
);

/** Says whether a picture shows real specimens or explains an idea. */
export const EvidenceRole: React.FC<{ observation: boolean }> = ({ observation }) => (
  <p className="mt-2 text-[0.875rem] text-lex-muted">{observation
    ? <><strong className="text-lex-body">Observation.</strong> Recorded from real specimens in the cited paper.</>
    : <><strong className="text-lex-body">Illustration.</strong> A drawing that explains the idea. It is not evidence; the cited papers are.</>}</p>
);

const hasSource = (sourceId: string): boolean => interactiveReference.sources.some((item) => item.id === sourceId);

function shortName(sourceId: string): string {
  const source = interactiveReference.sources.find((item) => item.id === sourceId);
  if (!source) return '';
  const names = (source.authors ?? []).map((author) => author.replace(/ [A-Z]+$/, ''));
  const who = names.length > 2 ? `${names[0]} et al.` : names.join(' and ');
  return `${who} ${source.year}`;
}

/** One tappable citation per source; opens the drawer at that source. */
export const Citations: React.FC<{ refs: EvidenceRef[]; onCite: (sourceId: string) => void; quotes?: boolean }> = ({ refs, onCite, quotes = false }) => (
  <ul className="text-[0.8125rem] leading-relaxed text-lex-muted">
    {refs.map((ref, i) => (
      <li key={`${ref.sourceId}-${i}`}>
        {quotes && ref.quote ? <span>“<SciText text={ref.quote} />” </span> : null}
        {hasSource(ref.sourceId) ? <button type="button" onClick={() => onCite(ref.sourceId)} className={`min-h-[44px] rounded-sm py-1 text-left font-medium text-lex-evidence underline underline-offset-2 ${FOCUS}`}>{shortName(ref.sourceId)}, {ref.locator}</button> : <span>Source missing, {ref.locator}</span>}
      </li>
    ))}
  </ul>
);
