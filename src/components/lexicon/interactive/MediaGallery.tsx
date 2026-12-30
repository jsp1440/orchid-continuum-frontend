import React from 'react';
import { interactiveReference, type InteractiveMedia } from '@/data/lexiconInteractive';
import { assetUrl } from '@/lib/lexiconInteractive';
import { FOCUS, SciText } from './TermText';

export const MediaGallery: React.FC<{ media: InteractiveMedia[]; onCite: (sourceId: string) => void }> = ({ media, onCite }) => (
  <ul className="space-y-8">
    {media.map((item) => {
      const source = interactiveReference.sources.find((candidate) => candidate.id === item.sourceId);
      return (
        <li key={item.id}>
          <figure className="m-0">
            <video controls playsInline preload="none" poster={assetUrl(item.poster)} src={assetUrl(item.url)} aria-label={item.title} className="w-full rounded-sm bg-black" />
            <figcaption className="mt-3 text-[14px] leading-relaxed text-stone-600">
              <span className="block text-[17px] font-semibold text-stone-900"><SciText text={item.title} /></span>
              <span className="block"><em>{item.taxon}</em>. {item.kind === 'micro_ct' ? 'X-ray micro-CT.' : 'Field video.'} {item.description}</span>
              <span className="block">{item.credit}, {item.figure}, {source?.license}. {item.modifications} <button type="button" onClick={() => onCite(item.sourceId)} className={`rounded-sm py-1 font-medium text-[#2F5A3D] underline underline-offset-2 ${FOCUS}`}>Source</button></span>
            </figcaption>
          </figure>
        </li>
      );
    })}
  </ul>
);
