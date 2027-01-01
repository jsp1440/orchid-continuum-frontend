import React, { useEffect } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { InteractiveMedia, InteractiveSource } from '@/data/lexiconInteractive';
import { LiteratureEvidence } from '../LiteratureEvidence';

export const SourceDrawer: React.FC<{
  open: boolean; onOpenChange: (open: boolean) => void; term: string; sources: InteractiveSource[]; media: InteractiveMedia[];
  focusId?: string; definitionSource: string;
}> = ({ open, onOpenChange, term, sources, media, focusId, definitionSource }) => {
  useEffect(() => {
    if (!open || !focusId) return undefined;
    const timer = window.setTimeout(() => document.getElementById(`source-${focusId}`)?.scrollIntoView({ block: 'start' }), 60);
    return () => window.clearTimeout(timer);
  }, [open, focusId]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="lexicon-themed w-full overflow-y-auto overscroll-contain bg-lex-paper p-5 text-lex-strong sm:w-[440px] sm:max-w-[440px] [&_a]:inline-flex [&_a]:min-h-[44px] [&_a]:items-center [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center">
        <SheetHeader className="pr-10 text-left">
          <SheetTitle className="font-serif text-2xl text-lex-strong" style={{ fontFamily: 'Georgia, serif' }}>Sources for {term}</SheetTitle>
          <SheetDescription className="text-[0.875rem] text-lex-muted">Links open the paper. All papers and media listed here are open access.</SheetDescription>
        </SheetHeader>
        <p className="mt-4 text-[0.875rem] leading-relaxed text-lex-muted"><strong className="text-lex-ink">Definition:</strong> {definitionSource}</p>
        <h3 className="mt-6 text-[0.9375rem] font-semibold text-lex-strong">Papers</h3>
        <div className="mt-2 space-y-3">
          {sources.map((source) => (
            <div key={source.id} id={`source-${source.id}`} className={`scroll-mt-4 rounded-sm ${source.id === focusId ? 'ring-2 ring-lex-link' : ''}`}><LiteratureEvidence records={[source]} /></div>
          ))}
          {!sources.length ? <p className="text-sm text-lex-muted">No papers are linked to this term yet.</p> : null}
        </div>
        {media.length ? (
          <>
            <h3 className="mt-6 text-[0.9375rem] font-semibold text-lex-strong">Microscopy and video</h3>
            <ul className="mt-2 space-y-3">
              {media.map((item) => {
                const source = sources.find((candidate) => candidate.id === item.sourceId);
                return (
                  <li key={item.id} className="rounded-sm border border-lex-line p-4 text-sm leading-relaxed text-lex-muted">
                    <p className="font-medium text-lex-strong">{item.title}</p>
                    <p><em>{item.taxon}</em>. {item.credit}, {item.figure}. {item.modifications}</p>
                    {source ? <p className="mt-1 flex flex-wrap gap-x-4"><a className="py-1 text-lex-link underline underline-offset-2" href={source.url} target="_blank" rel="noopener noreferrer">Original</a><a className="py-1 text-lex-link underline underline-offset-2" href={source.licenseUrl} target="_blank" rel="noopener noreferrer">{source.license}</a></p> : null}
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
};
