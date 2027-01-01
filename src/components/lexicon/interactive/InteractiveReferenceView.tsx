import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { LexiconEntry } from '@/data/types';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { buildTermIndex, getMaterial, isDisputed, isPrototypeTerm, isSharedName, resolveTerm, sharedNames, withPrototypeTerms } from '@/lib/lexiconInteractive';
import { CERTAINTY_LABELS, PendingNote, ReviewStateChip } from '../ui';
import { ConceptMap } from './ConceptMap';
import { MediaGallery } from './MediaGallery';
import { SequencePlayer } from './SequencePlayer';
import { SourceDrawer } from './SourceDrawer';
import { TermIndexPanel } from './TermIndexPanel';
import { Citations, FOCUS, SciText, TermText } from './TermText';
import { ZoomablePlate } from './ZoomablePlate';

export const DEFAULT_INTERACTIVE_SLUG = 'pollination';
const TAB = 'min-h-[48px] flex-1 rounded-sm px-3 text-[0.9375rem] text-lex-body data-[state=active]:bg-lex-surface data-[state=active]:text-lex-link dark:data-[state=active]:bg-lex-accent dark:data-[state=active]:text-white sm:flex-none sm:px-5';

export const InteractiveReferenceView: React.FC<{
  entries: LexiconEntry[]; slug?: string; onSelect: (slug: string) => void; onOpenEntry: (slug: string) => void;
}> = ({ entries, slug = DEFAULT_INTERACTIVE_SLUG, onSelect, onOpenEntry }) => {
  const terms = useMemo(() => withPrototypeTerms(entries), [entries]);
  const index = useMemo(() => buildTermIndex(terms), [terms]);
  const shared = useMemo(() => sharedNames(terms), [terms]);
  const entry = terms.find((item) => item.slug === slug);
  const material = useMemo(() => getMaterial(slug), [slug]);
  const { concept, plates, sequences, media, sets, sources } = material;
  const firstTab = slug === 'pollination' && sequences.length ? 'steps' : plates.length ? 'plates' : sequences.length ? 'steps' : 'media';
  const [tab, setTab] = useState(firstTab);
  const [plateId, setPlateId] = useState(plates[0]?.id);
  const [query, setQuery] = useState('');
  const [onlyInteractive, setOnlyInteractive] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);
  const [drawer, setDrawer] = useState<{ open: boolean; focusId?: string }>({ open: false });
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    setTab(firstTab);
    setPlateId(getMaterial(slug).plates[0]?.id);
    setDrawer({ open: false });
    if (firstRender.current) { firstRender.current = false; return; }
    heading.current?.focus({ preventScroll: true });
  }, [slug, firstTab]);

  const labelFor = (target: string) => {
    const name = terms.find((item) => item.slug === target)?.preferred_term.split('/').map((part) => part.trim());
    if (!name) return target;
    return target === 'pollinium' ? 'Pollinia' : name[0];
  };
  const select = (target: string) => { setIndexOpen(false); onSelect(target); };
  const cite = (focusId: string) => setDrawer({ open: true, focusId });
  const plate = plates.find((item) => item.id === plateId) ?? plates[0];
  const panel = (idPrefix: string) => (
    <TermIndexPanel idPrefix={idPrefix} entries={terms} activeSlug={slug} query={query} onQuery={setQuery} onlyInteractive={onlyInteractive} onOnlyInteractive={setOnlyInteractive} onSelect={select} />
  );
  const prototype = entry ? isPrototypeTerm(entry) : false;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <p role="note" className="rounded-sm border border-amber-300 bg-amber-50 dark:border-amber-300/50 dark:bg-amber-300/10 px-4 py-3 dark:text-amber-100 text-[0.875rem] leading-relaxed text-amber-950"><strong>Prototype.</strong> This interactive reference is under construction. No botanist has reviewed its drawings, labels or explanations.</p>

      <div className="mt-6 lg:grid lg:grid-cols-[270px,minmax(0,1fr)] lg:gap-8">
        <aside className="hidden lg:block"><div className="sticky top-28 h-[calc(100vh-9rem)]">{panel('lexicon-interactive')}</div></aside>

        <div className="min-w-0">
          <div className="mb-5 lg:hidden">
            <button type="button" onClick={() => setIndexOpen(true)} className={`flex min-h-[48px] w-full items-center justify-between rounded-sm border border-lex-line-strong bg-lex-surface px-4 text-left text-[1rem] text-lex-body ${FOCUS}`}><span>Search all {terms.length} terms</span><svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M13 13l4 4" strokeLinecap="round" /></svg></button>
          </div>

          {!entry ? (
            <div className="py-16 text-center"><h2 className="font-serif text-3xl text-lex-strong" style={{ fontFamily: 'Georgia, serif' }}>That term is not in the Lexicon</h2><button type="button" onClick={() => select(DEFAULT_INTERACTIVE_SLUG)} className={`mt-5 min-h-[48px] rounded-full bg-lex-accent px-6 font-semibold text-white ${FOCUS}`}>Start with pollination</button></div>
          ) : (
            <article>
              <header>
                <h2 ref={heading} tabIndex={-1} className="font-serif text-4xl leading-tight text-lex-strong focus:outline-none sm:text-5xl" style={{ fontFamily: 'Georgia, serif' }}>{entry.preferred_term}</h2>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <ReviewStateChip state={entry.review_state ?? 'draft'} />
                  <span className="text-[0.875rem] text-lex-muted">{prototype ? 'New draft term, not yet a Lexicon record' : entry.category}</span>
                  {entry.certainty_summary ? <span className="text-[0.875rem] text-lex-muted">Certainty: {CERTAINTY_LABELS[entry.certainty_summary]}</span> : null}
                </div>
                <p className="mt-4 max-w-3xl text-[1.1875rem] leading-relaxed text-lex-ink">{entry.quick_definition ? <TermText text={entry.quick_definition} index={index} currentSlug={slug} onSelect={select} /> : 'No definition has been written yet.'}</p>
                {isDisputed(entry.certainty_summary) ? <p role="note" className="mt-3 max-w-3xl border-l-2 border-lex-link pl-4 text-[1rem] leading-relaxed text-lex-body"><strong>Disputed.</strong> The Lexicon does not treat this term as settled. Read the definition as one view.</p> : null}
                {concept ? <div className="mt-4 max-w-3xl border-l-2 border-lex-eyebrow pl-4"><p className="text-[1rem] leading-relaxed text-lex-body"><TermText text={concept.takeaway} index={index} currentSlug={slug} onSelect={select} /></p><div className="mt-1"><Citations refs={concept.evidence} onCite={cite} /></div></div> : null}
                {entry.related_terminology?.length ? (
                  <div className="mt-5"><h3 className="text-[0.875rem] font-semibold text-lex-body">Related terms</h3>
                    <ul className="mt-2 flex flex-wrap gap-2">{entry.related_terminology.map((label) => {
                      const target = resolveTerm(index, label);
                      return <li key={label}>{target && target !== slug ? <button type="button" onClick={() => select(target)} className={`min-h-[44px] rounded-full border border-lex-link/40 bg-lex-surface px-4 text-[0.9375rem] font-medium text-lex-link ${FOCUS}`}>{label}</button> : <span className="inline-flex min-h-[44px] items-center rounded-full border border-dashed border-lex-line-strong px-4 text-[0.875rem] text-lex-faint">{label}, {isSharedName(shared, label) ? 'used for more than one term' : 'no record yet'}</span>}</li>;
                    })}</ul>
                  </div>
                ) : null}
                <div className="mt-5 flex flex-wrap gap-2">
                  <button type="button" onClick={() => setDrawer({ open: true })} className={`min-h-[48px] rounded-full bg-[#4A7C59] px-5 text-[0.9375rem] font-semibold text-white hover:bg-[#3C6549] ${FOCUS}`}>Sources ({sources.length})</button>
                  {!prototype ? <button type="button" onClick={() => onOpenEntry(slug)} className={`min-h-[48px] rounded-full border border-lex-line-strong px-5 text-[0.9375rem] font-medium text-lex-ink hover:bg-lex-surface ${FOCUS}`}>Full Lexicon entry</button> : null}
                </div>
              </header>

              {sets.map((set) => <div key={set.id} className="mt-8"><ConceptMap set={set} activeSlug={slug} labelFor={labelFor} onSelect={select} onCite={cite} /></div>)}

              {concept ? (
                <Tabs value={tab} onValueChange={setTab} className="mt-8">
                  <TabsList className="flex h-auto w-full justify-start gap-1 rounded-sm bg-lex-tabs p-1 sm:w-auto sm:inline-flex">
                    {plates.length ? <TabsTrigger value="plates" className={TAB}>Plates</TabsTrigger> : null}
                    {sequences.length ? <TabsTrigger value="steps" className={TAB}>Step by step</TabsTrigger> : null}
                    {media.length ? <TabsTrigger value="media" className={TAB}>Video</TabsTrigger> : null}
                  </TabsList>
                  <TabsContent value="plates" className="mt-4">
                    {plates.length > 1 ? <div className="mb-4 flex gap-2 overflow-x-auto pb-2" role="group" aria-label="Choose a plate">{plates.map((item) => <button key={item.id} type="button" onClick={() => setPlateId(item.id)} aria-pressed={item.id === plate?.id} className={`min-h-[52px] w-[190px] flex-none rounded-sm border px-3 py-2 text-left text-[0.875rem] leading-snug ${item.id === plate?.id ? 'border-lex-link bg-lex-accent/[0.08] font-semibold text-lex-link-deep' : 'border-lex-line-strong bg-lex-surface text-lex-body'} ${FOCUS}`}><SciText text={item.title} /></button>)}</div> : null}
                    {plate ? <ZoomablePlate plate={plate} activeSlug={slug} onSelect={select} onCite={cite} /> : null}
                  </TabsContent>
                  <TabsContent value="steps" className="mt-4">{sequences.map((sequence) => <SequencePlayer key={sequence.id} sequence={sequence} index={index} activeSlug={slug} labelFor={labelFor} onSelect={select} onCite={cite} />)}</TabsContent>
                  <TabsContent value="media" className="mt-4"><MediaGallery media={media} onCite={cite} /></TabsContent>
                </Tabs>
              ) : <div className="mt-8"><PendingNote label="No interactive plate or animation for this term yet." detail="The definition and related terms above come from the existing Lexicon record." /></div>}

              {concept?.exception ? <section className="mt-8 rounded-sm border border-lex-line bg-lex-surface p-5"><h3 className="text-[1rem] font-semibold text-lex-strong">Not every orchid does this</h3><p className="mt-1 text-[0.9375rem] leading-relaxed text-lex-body"><SciText text={concept.exception.text} /></p><div className="mt-2"><Citations refs={concept.exception.evidence} onCite={cite} /></div></section> : null}
            </article>
          )}
        </div>
      </div>

      <Sheet open={indexOpen} onOpenChange={setIndexOpen}>
        <SheetContent side="left" className="lexicon-themed flex w-[88%] flex-col bg-lex-paper p-5 pt-14 text-lex-strong sm:max-w-[400px] [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center">
          <SheetTitle className="sr-only">Term index</SheetTitle><SheetDescription className="sr-only">Search and open any Lexicon term.</SheetDescription>
          <div className="min-h-0 flex-1">{panel('lexicon-interactive-sheet')}</div>
        </SheetContent>
      </Sheet>
      {entry ? <SourceDrawer open={drawer.open} onOpenChange={(open) => setDrawer((current) => ({ ...current, open }))} focusId={drawer.focusId} term={labelFor(slug)} sources={sources} media={media} definitionSource={prototype ? 'drafted for this prototype from the papers below. Not reviewed.' : `${entry.provenance?.source ?? entry.source_system ?? 'no source recorded'}. Review state: ${entry.review_state ?? 'draft'}.`} /> : null}
    </div>
  );
};
