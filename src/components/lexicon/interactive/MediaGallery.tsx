import React from 'react';
import { interactiveReference, type InteractiveMedia } from '@/data/lexiconInteractive';
import { assetUrl } from '@/lib/lexiconInteractive';
import { EvidenceRole, FOCUS, SciText } from './TermText';

export const MediaGallery: React.FC<{ media: InteractiveMedia[]; onCite: (sourceId: string) => void }> = ({ media, onCite }) => (
  <ul className="space-y-8">
    {media.map((item) => {
      const source = interactiveReference.sources.find((candidate) => candidate.id === item.sourceId);
      return (
        <li key={item.id}>
          <figure className="m-0">
            <EvidenceRole observation />
            <video controls playsInline preload="none" poster={assetUrl(item.poster)} src={assetUrl(item.url)} aria-label={item.title} className="mt-2 w-full rounded-sm bg-black" />
            <figcaption className="mt-3 text-[0.875rem] leading-relaxed text-lex-muted">
              <span className="block text-[1.0625rem] font-semibold text-lex-strong"><SciText text={item.title} /></span>
              <span className="block"><em>{item.taxon}</em>. {item.kind === 'micro_ct' ? 'X-ray micro-CT.' : 'Field video.'} {item.description}</span>
              <span className="block">{item.credit}, {item.figure}, {source?.license}. {item.modifications} <button type="button" onClick={() => onCite(item.sourceId)} className={`rounded-sm py-1 font-medium text-lex-evidence underline underline-offset-2 ${FOCUS}`}>Source</button></span>
            </figcaption>
          </figure>
        </li>
      );
    })}
  </ul>
);
