import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Database } from 'lucide-react';
import { fetchGenusGraphEvidence, genusGraphSourceUrl, type GenusGraphResult } from '@/lib/knowledgeGraph';
import {
  genusProfileAtlasHref,
  genusProfileCalyxHref,
  genusProfileResearchHref,
  genusProfileSpeciesHref,
} from '@/lib/genusProfileNavigation';
import { speciesPageHref } from '@/lib/speciesDossier';

/** A route segment that can only be a genus name (one capitalised word, as the profile helpers require). */
const GENUS_NAME = /^[A-Z][a-z]+(-[a-z]+)?$/;

/**
 * The genus a /genus/:name route names, in canonical capitalisation, or null
 * when the segment cannot be a genus name at all.
 */
export function liveProfileGenus(name: string): string | null {
  const raw = String(name ?? '').trim();
  if (!raw || raw.length > 60) return null;
  const genus = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
  return GENUS_NAME.test(genus) ? genus : null;
}

/**
 * Genus Profile for a genus that is not in the curated field guide.
 *
 * The homepage Featured Genus rotation (and the backend featured-genus
 * selection) can feature a genus the field guide has no entry for, for example
 * Phalaenopsis. Its "Genus Profile" link used to end on "We don't yet have a
 * detailed profile". This page instead lists the species the public knowledge
 * graph records for the genus (genus_contains_species edges backed by
 * public.taxonomy_species rows), each linking to its species dossier by name,
 * and keeps the Atlas, Calyx, Research and species-search continuations.
 *
 * Nothing here is authored: no description, species count, region or ecology
 * is invented. When the graph has no answer, the page says so.
 */
const LiveGenusProfile: React.FC<{ genus: string }> = ({ genus }) => {
  const [graph, setGraph] = useState<GenusGraphResult | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setGraph(null);
    fetchGenusGraphEvidence(genus, ctrl.signal)
      .then((result) => {
        if (!ctrl.signal.aborted) setGraph(result);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setGraph({ status: 'unavailable' });
      });
    return () => ctrl.abort();
  }, [genus]);

  const evidence = graph?.status === 'ok' && graph.evidence.genus === genus ? graph.evidence : null;
  const speciesLinks = evidence?.speciesLinks ?? [];

  const continuations = [
    { label: 'Atlas', to: genusProfileAtlasHref(genus) },
    { label: 'Ask Calyx', to: genusProfileCalyxHref(genus) },
    { label: 'Research', to: genusProfileResearchHref(genus) },
    { label: `All ${genus} species`, to: genusProfileSpeciesHref(genus) },
  ];

  return (
    <div data-testid="live-genus-profile" data-genus={genus}>
      <div className="max-w-[1200px] mx-auto px-6 lg:px-10">
        <Link
          to="/"
          className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] uppercase text-[#c9a24a] hover:text-[#d8b35a]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Hub
        </Link>
      </div>

      <section className="max-w-[1200px] mx-auto px-6 lg:px-10 mt-8">
        <div className="font-mono text-[10px] tracking-[0.36em] uppercase text-[#c9a24a]/85">Genus Profile</div>
        <h1
          className="mt-3 italic leading-[0.95]"
          style={{ fontFamily: '"Playfair Display",Georgia,serif', fontSize: 'clamp(2.6rem,6vw,4.6rem)' }}
        >
          {genus}
        </h1>
        <p className="mt-5 max-w-3xl text-[#d8e0c8] leading-relaxed">
          The field guide has no written profile for {genus} yet. The species below are the ones the Orchid
          Continuum public knowledge graph records for this genus, each with its graph record.
        </p>
      </section>

      <section aria-label={`${genus} species in the knowledge graph`} className="max-w-[1200px] mx-auto px-6 lg:px-10 mt-12">
        <h2 className="font-mono text-[10px] tracking-[0.28em] uppercase text-[#c9a24a] mb-4">Species</h2>
        {graph === null && (
          <p data-testid="live-genus-species-state" data-state="loading" className="text-[#cfc8b8]/80">
            Reading the knowledge graph…
          </p>
        )}
        {graph !== null && speciesLinks.length === 0 && (
          <p data-testid="live-genus-species-state" data-state={evidence ? 'empty' : graph.status === 'ok' ? 'unavailable' : graph.status} className="text-[#cfc8b8]/80">
            {evidence
              ? `The knowledge graph has no species records for ${genus} yet.`
              : graph.status === 'not_found'
                ? `The knowledge graph has no entry for ${genus}.`
                : 'The knowledge graph did not answer just now. The links below still work.'}
          </p>
        )}
        {speciesLinks.length > 0 && (
          <ul data-testid="live-genus-species" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {speciesLinks.map(({ species, edgeId, taxonomyId }) => (
              <li key={`${edgeId}:${species}`} className="rounded-xl bg-[#f5f0e8] text-[#2f3b21] px-4 py-3">
                <Link
                  to={speciesPageHref(species, species)}
                  className="font-display italic text-[17px] hover:text-[#b08a1e]"
                >
                  {species}
                </Link>
                <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-[#7b724f]">
                  <Database className="h-3 w-3 shrink-0" />
                  <span>Graph edge {edgeId} · taxonomy_species record {taxonomyId}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {evidence && (
          <a className="mt-4 inline-block text-sm underline text-[#d8e0c8]" href={genusGraphSourceUrl(genus).href}>
            View the underlying graph records
          </a>
        )}
      </section>

      <section className="max-w-[1200px] mx-auto px-6 lg:px-10 mt-16 pt-10 border-t border-white/10">
        <div className="font-mono text-[10px] tracking-[0.28em] uppercase text-[#a9b896] mb-4">Continue across the Continuum</div>
        <div className="flex flex-wrap gap-3">
          {continuations.map((p) => (
            <Link
              key={p.label}
              to={p.to}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#c9a24a]/40 hover:border-[#c9a24a] hover:bg-[#c9a24a]/[0.08] font-mono text-[10px] tracking-[0.2em] uppercase text-[#f5f0e8]"
            >
              {p.label}
              <ArrowRight className="h-3.5 w-3.5 text-[#c9a24a]" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
};

export default LiveGenusProfile;
