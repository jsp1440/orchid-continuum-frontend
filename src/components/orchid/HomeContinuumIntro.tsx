import React from 'react';
import { Link } from 'react-router-dom';
import discoveryPhotos from '@/lib/discoveryPhotos.json';

const ACTIONS = [
  { label: 'Species', to: '/species' },
  { label: 'Atlas', to: '/atlas' },
  { label: 'Lexicon', to: '/lexicon' },
  { label: 'Identification', to: '/orchid-identification' },
];

const HomeContinuumIntro: React.FC = () => (
  <section
    id="what-is-the-continuum"
    aria-labelledby="continuum-intro-title"
    className="relative overflow-hidden border-b border-white/[0.08] bg-[#101f14] text-[#f5f0e8]"
  >
    <div
      className="pointer-events-none absolute inset-0"
      style={{
        background:
          'radial-gradient(ellipse at 10% 0%, rgba(212,179,74,0.12) 0%, transparent 45%),' +
          'linear-gradient(180deg, #102416 0%, #0a170f 100%)',
      }}
    />

    <div className="relative z-10 mx-auto max-w-[1400px] px-4 py-6 sm:px-6 md:py-9 lg:px-10">
      <p className="inline-flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.26em] text-[#d4b34a]">
        <span className="inline-block h-px w-6 bg-[#d4b34a]/60" aria-hidden="true" />
        The Orchid Continuum
      </p>

      <div className="grid gap-x-6 md:grid-cols-2">
          <h1
            id="continuum-intro-title"
            className="mt-2 max-w-4xl md:col-start-1 md:row-start-1 leading-[1.08] tracking-[-0.01em] text-[#fffaf0]"
            style={{
              fontFamily: '"Playfair Display","Cormorant Garamond",Georgia,serif',
              fontWeight: 500,
              fontSize: 'clamp(2.2rem, 5vw, 4.8rem)',
            }}
          >
            Connecting the world's orchid knowledge.
          </h1>
        <figure className="relative my-2 grid grid-cols-[.85fr_1.15fr] overflow-hidden rounded-2xl bg-[#0b2426] md:col-start-2 md:row-start-1 md:row-span-3">
          <img className="h-36 w-full object-cover sm:h-56 md:h-80" src="/images/discovery/346870202.webp" alt="Blue-violet flowers of Disa graminifolia" />
          <div className="flex min-w-0 flex-col justify-center px-1 pb-7 pt-1 md:px-3">
            <p className="text-center text-[10px] uppercase tracking-widest text-amber-200">Illustration · how knowledge connects</p>
            <img src="/images/graph/conceptual-web.svg" className="mx-auto max-h-24 w-full sm:max-h-40 md:max-h-64" alt="Conceptual web of fungi, pollinators, species, specimens, regions, field notes, photographs, botanical plates and publications. Each group connects to several others." />
          </div>
          <figcaption className="absolute inset-x-0 bottom-0 bg-black/80 px-4 py-2 text-sm">
            <i>Disa graminifolia</i> · <a className="underline" href={discoveryPhotos.find(photo => photo.id === 346870202)?.source}>iNaturalist photograph</a> · CC0
          </figcaption>
        </figure>
          <nav aria-label="Start exploring" className="my-2 flex md:col-start-1 md:row-start-3 flex-wrap gap-3">
            <Link className="rounded-full bg-amber-200 px-4 py-2 font-medium text-stone-900" to="/knowledge-graph">Explore the Graph</Link>
            <Link className="rounded-full border border-amber-200 px-4 py-2" to="/calyx">Meet Calyx</Link>
          </nav>
        <div className="md:col-start-1 md:row-start-2">
          <p className="mt-3 max-w-xl text-base leading-relaxed text-stone-200">Centuries of field notes, specimens and studies describe the same orchids under different names. The Continuum connects those records for research, education and conservation.</p>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-200">Calyx is an AI-assisted guide to botanical evidence. Use it to examine a source, compare interpretations or unpack a scientific term.</p>
        </div>
      </div>

      <nav aria-label="Explore the Orchid Continuum" className="mt-3 flex flex-wrap gap-2">
        {ACTIONS.map((action) => (
          <Link
            key={action.to}
            to={action.to}
            className="inline-flex min-h-[32px] items-center rounded-full border border-[#d4b34a]/40 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#f5f0e8] transition-colors hover:border-[#d4b34a] hover:bg-[#d4b34a]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4b34a]"
          >
            {action.label}
          </Link>
        ))}
      </nav>
    </div>
  </section>
);

export default HomeContinuumIntro;
