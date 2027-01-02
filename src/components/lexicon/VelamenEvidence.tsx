import React, { useState } from 'react';

const original = 'https://link.springer.com/article/10.1007/s00339-020-04047-7/figures/2';
const paper = 'https://doi.org/10.1007/s00339-020-04047-7';
const imageUrl = 'https://media.springernature.com/lw685/springer-static/image/art%3A10.1007%2Fs00339-020-04047-7/MediaObjects/339_2020_4047_Fig2_HTML.jpg';

const panels = [
  { id: 'cross', label: 'Cross section', panel: 'b', x: 345, y: 0, width: 340, height: 230, scale: 100, description: 'Cut across the root: the section shows the outlines of the velamen cells.' },
  { id: 'longitudinal', label: 'Longitudinal section', panel: 'c', x: 0, y: 237, width: 340, height: 232, scale: 50, description: 'Cut along the root. The paper estimates velamen cells in this species are about 1.5 times as long as they are wide.' },
] as const;

const choices = [
  { id: 'both', label: 'Compare both' },
  ...panels.map(({ id, label }) => ({ id, label })),
] as const;

export function VelamenEvidence({ conceptSlug }: { conceptSlug: string }) {
  if (conceptSlug !== 'velamen') return null;
  return <VelamenMicrographs />;
}

function VelamenMicrographs() {
  const [view, setView] = useState<(typeof choices)[number]['id']>('both');
  const [unavailable, setUnavailable] = useState(false);
  const visible = panels.filter((panel) => view === 'both' || view === panel.id);
  return (
    <section id="velamen-micrographs" aria-labelledby="velamen-micrographs-title" className="scroll-mt-24 rounded-sm border border-stone-200 bg-white p-4 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-wider text-[#3C664A]">Observed anatomy · electron microscopy</p>
      <h2 id="velamen-micrographs-title" className="mt-2 text-2xl font-semibold text-stone-900">Inside an orchid root</h2>
      <p className="mt-2 text-sm leading-relaxed text-stone-700">
        Two views of the velamen in <i>Dendrobium nobile</i>. The panels are shown at different magnifications; compare their original scale bars.
      </p>
      <div role="group" aria-label="Choose a microscopy view" className="my-4 flex flex-wrap gap-2">
        {choices.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
            className={`min-h-11 rounded border px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C664A] ${view === id ? 'border-[#3C664A] bg-[#3C664A] text-white' : 'border-stone-300 text-stone-800 hover:bg-stone-100'}`}>
            {label}
          </button>
        ))}
      </div>
      {unavailable ? (
        <p role="status" className="rounded bg-stone-100 p-3 text-sm text-stone-800">The microscopy image couldn’t load. You can still <a className="underline" href={original}>view it at the publisher</a>.</p>
      ) : (
        <div className={`grid gap-4 ${view === 'both' ? 'sm:grid-cols-2' : 'max-w-xl'}`}>
          {visible.map((panel) => (
            <figure key={panel.id} className="min-w-0">
              <div className="relative overflow-hidden rounded-sm bg-stone-100" style={{ aspectRatio: `${panel.width} / ${panel.height}` }}>
                <img src={imageUrl}
                  alt={`Scanning electron micrograph of Dendrobium nobile velamen, ${panel.label.toLowerCase()}; scale bar ${panel.scale} µm.`}
                  width={685} height={469} loading="lazy" onError={() => setUnavailable(true)}
                  className="absolute h-auto max-w-none"
                  style={{ width: `${(685 / panel.width) * 100}%`, left: `${(-panel.x / panel.width) * 100}%`, top: `${(-panel.y / panel.height) * 100}%` }} />
              </div>
              <figcaption className="mt-2 text-sm text-stone-700">
                <strong>{panel.label}</strong> · Fig. 2{panel.panel}, scale bar {panel.scale} µm. {panel.description}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      <p className="mt-5 border-t border-stone-200 pt-3 text-xs leading-relaxed text-stone-700">
        Hauber, Konrad &amp; Roth-Nebelsick (2020), <a href={paper} className="underline"><i>Applied Physics A</i></a>.{' '}
        <a href={original} className="underline">Original figure</a> ·{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" className="underline">CC BY 4.0</a>. Panels cropped for comparison; original scale bars retained.
      </p>
    </section>
  );
}
