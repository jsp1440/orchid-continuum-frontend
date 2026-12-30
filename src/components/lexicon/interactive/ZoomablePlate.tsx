import React, { useEffect, useState } from 'react';
import type { InteractivePlate, PlateHotspot } from '@/data/lexiconInteractive';
import { assetUrl } from '@/lib/lexiconInteractive';
import { AssetKindLabel, PendingNote } from '../ui';
import { FOCUS, SciText } from './TermText';
import { MAX_ZOOM, MIN_ZOOM, usePanZoom } from './usePanZoom';

const CONTROL = `inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-stone-300 bg-white px-3 text-[15px] font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-40 ${FOCUS}`;

export const ZoomablePlate: React.FC<{
  plate: InteractivePlate; activeSlug?: string; onSelect: (slug: string) => void; onCite: (sourceId: string) => void;
}> = ({ plate, activeSlug, onSelect, onCite }) => {
  const { frameRef, view, zoomBy, zoomTo, panBy, reset, wasDragged, handlers } = usePanZoom(plate.id);
  const [labels, setLabels] = useState(true);
  const [markers, setMarkers] = useState(true);
  const [open, setOpen] = useState<PlateHotspot | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setOpen(null); setFailed(false); setLabels(true); }, [plate.id]);

  const choose = (spot: PlateHotspot, zoom: boolean) => {
    setOpen(spot);
    if (zoom) zoomTo(spot.x / plate.width, spot.y / plate.height, Math.max(view.scale, 2.5));
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.target !== event.currentTarget) return;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => panBy(60, 0), ArrowRight: () => panBy(-60, 0), ArrowUp: () => panBy(0, 60), ArrowDown: () => panBy(0, -60),
      '+': () => zoomBy(1.4), '=': () => zoomBy(1.4), '-': () => zoomBy(1 / 1.4), 0: reset,
    };
    if (moves[event.key]) { event.preventDefault(); moves[event.key](); }
  };

  return (
    <figure className="m-0">
      <div className="flex flex-wrap items-center gap-2">
        <AssetKindLabel kind={plate.kind} />
        {plate.origin === 'draft_plate' ? <span className="rounded-sm bg-[#7a2e5d] px-2 py-0.5 text-[11px] font-semibold text-white">Draft, not expert reviewed</span> : <span className="rounded-sm border border-[#4A7C59]/40 bg-[#4A7C59]/10 px-2 py-0.5 text-[11px] font-semibold text-[#2F5A3D]">Published figure, {plate.provenance?.license}</span>}
      </div>
      <h4 className="mt-2 font-serif text-xl text-stone-900" style={{ fontFamily: 'Georgia, serif' }}><SciText text={plate.title} /></h4>

      {failed ? (
        <div className="mt-3"><PendingNote label="This plate is not included in this copy of the site." detail={plate.origin === 'draft_plate' ? 'Draft plates are held back until the owner chooses a licence and a botanist has checked them.' : 'The image file could not be loaded.'} /></div>
      ) : (
        <>
          <div
            ref={frameRef} {...handlers} onKeyDown={onKeyDown} tabIndex={0} role="group"
            aria-label={`${plate.title}. Pinch or use the zoom buttons to look closer; drag to move.`}
            className={`relative mt-3 w-full select-none overflow-hidden rounded-sm border border-stone-300 bg-white ${view.scale > 1 ? 'cursor-grab' : ''} ${FOCUS}`}
            style={{ aspectRatio: `${plate.width} / ${plate.height}`, maxHeight: '78vh', maxWidth: `calc(78vh * ${plate.width / plate.height})`, touchAction: view.scale > 1 ? 'none' : 'pan-y' }}
          >
            <div className="absolute inset-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
              <img src={assetUrl(labels || !plate.unlabelled_url ? plate.url : plate.unlabelled_url)} alt={plate.alt_text} draggable={false} onError={() => setFailed(true)} className="absolute left-0 w-full max-w-none"
                style={!labels && plate.unlabelled_box ? { top: `${(plate.unlabelled_box.y / plate.height) * 100}%`, height: `${(plate.unlabelled_box.height / plate.height) * 100}%` } : { top: 0, height: '100%' }} />
              {markers ? plate.hotspots.map((spot, i) => {
                const active = open?.id === spot.id || (!open && Boolean(spot.slug) && spot.slug === activeSlug);
                return (
                  <button key={spot.id} type="button" aria-label={`${i + 1}: ${labels ? spot.label : 'show the name of this part'}`} aria-pressed={open?.id === spot.id}
                    onClick={() => { if (!wasDragged()) choose(spot, false); }}
                    className="group absolute flex h-9 w-9 items-center justify-center rounded-full focus:outline-none"
                    style={{ left: `${(spot.x / plate.width) * 100}%`, top: `${(spot.y / plate.height) * 100}%`, transform: `translate(-50%, -50%) scale(${1 / view.scale})` }}>
                    <span className={`flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-white text-[11px] font-bold leading-none text-white shadow group-focus-visible:ring-2 group-focus-visible:ring-[#6B3FA0] group-focus-visible:ring-offset-2 ${active ? 'bg-[#6B3FA0]' : 'bg-stone-800/85'}`}>{i + 1}</span>
                  </button>
                );
              }) : null}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className={CONTROL} onClick={() => zoomBy(1 / 1.5)} disabled={view.scale <= MIN_ZOOM} aria-label="Zoom out">−</button>
            <button type="button" className={CONTROL} onClick={() => zoomBy(1.5)} disabled={view.scale >= MAX_ZOOM} aria-label="Zoom in">+</button>
            <button type="button" className={CONTROL} onClick={reset} disabled={view.scale === 1}>Whole plate</button>
            <button type="button" className={CONTROL} onClick={() => setMarkers((on) => !on)} aria-pressed={!markers}>{markers ? 'Hide markers' : 'Show markers'}</button>
            {plate.unlabelled_url ? <button type="button" className={CONTROL} onClick={() => { setLabels((on) => !on); setOpen(null); }} aria-pressed={!labels}>{labels ? 'Test yourself' : 'Show labels'}</button> : null}
            <span className="text-[13px] text-stone-500" aria-live="off">{Math.round(view.scale * 100)}%</span>
          </div>

          <div aria-live="polite">
            {open ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#6B3FA0]/30 bg-[#6B3FA0]/[0.06] px-4 py-3">
                <p className="text-[15px] text-stone-800"><strong><SciText text={open.label} />.</strong> <SciText text={open.note ?? (open.slug ? '' : 'No Lexicon record yet.')} /></p>
                {open.slug && open.slug !== activeSlug ? <button type="button" onClick={() => onSelect(open.slug!)} className={`min-h-[44px] rounded-full bg-[#6B3FA0] px-4 text-sm font-semibold text-white ${FOCUS}`}>Open this term</button> : null}
              </div>
            ) : null}
          </div>

          {labels ? (
            <ol className="mt-3 flex flex-wrap gap-2" aria-label="Labeled parts">
              {plate.hotspots.map((spot, i) => (
                <li key={spot.id}><button type="button" onClick={() => choose(spot, true)} className={`min-h-[44px] rounded-full border px-3 text-[14px] ${open?.id === spot.id ? 'border-[#6B3FA0] bg-[#6B3FA0] text-white' : 'border-stone-300 bg-white text-stone-700'} ${FOCUS}`}><span className="font-semibold">{i + 1}</span> <SciText text={spot.label} /></button></li>
              ))}
            </ol>
          ) : <p className="mt-3 text-[14px] text-stone-600">Name each numbered part, then tap its marker to check.</p>}
        </>
      )}

      <figcaption className="mt-4 space-y-2 text-[14px] leading-relaxed text-stone-600">
        <p className="text-stone-700"><SciText text={plate.caption ?? ''} /></p>
        {plate.limits ? <p><strong className="text-stone-700">Take care:</strong> <SciText text={plate.limits} /></p> : null}
        <p>
          {plate.origin === 'published_figure' ? <>{plate.provenance?.illustrator_or_photographer}, {plate.provenance?.license}. {plate.provenance?.citation} </> : <>{plate.provenance?.ai_generation_disclosure} {plate.provenance?.license}. </>}
          <button type="button" onClick={() => onCite(plate.sourceIds[0])} className={`rounded-sm py-1 font-medium text-[#2F5A3D] underline underline-offset-2 ${FOCUS}`}>{plate.origin === 'published_figure' ? 'Source' : 'References used'}</button>
        </p>
      </figcaption>
    </figure>
  );
};
