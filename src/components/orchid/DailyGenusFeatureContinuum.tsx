import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Database, Globe2, MessageCircle } from 'lucide-react';
import { useDailyGenus } from '@/lib/dailyGenusContext';
import type { ContinuumDomainState } from '@/lib/featuredTaxonContinuum';
import {
  featuredTaxonAtlasHref,
  featuredTaxonCalyxHref,
  featuredTaxonGenusProfileHref,
} from '@/lib/featuredTaxonNavigation';
import {
  authoredScientificName,
  displayScientificName,
  normalizedMediaKey,
  normalizedTaxonKey,
  selectRepresentativeMedia,
} from '@/lib/genusProfileDataQuality';
import { homepageHeroMedia, type GenusMediaItem } from '@/lib/genusMediaResolver';

const DOMAIN_LABELS: Record<ContinuumDomainState['domain'], string> = {
  taxonomy: 'Taxonomy',
  media: 'Media',
  occurrences: 'Occurrences',
  traits: 'Traits',
  literature: 'Literature',
  pollinators: 'Pollinators',
  conservation: 'Conservation',
};

function EvidenceBadge({ item }: { item: ContinuumDomainState }) {
  return (
    <div className="rounded-lg border border-[#d9caa8] bg-[#fffaf0]/95 p-3">
      <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#8a8062]">
        {DOMAIN_LABELS[item.domain]}
      </p>
      <p className="mt-1 text-sm text-[#24321f]">
        {item.nodes} {item.nodes === 1 ? 'node' : 'nodes'} · {item.edges} {item.edges === 1 ? 'relationship' : 'relationships'}
      </p>
    </div>
  );
}

function ContinuumPhotograph({
  item,
  className,
  onUnavailable,
}: {
  item: GenusMediaItem;
  className?: string;
  onUnavailable: (mediaKey: string) => void;
}) {
  const displayName = displayScientificName(item.scientific_name);
  return (
    <img
      src={item.image_url}
      alt={`${displayName} photograph supplied by ${item.source_name}`}
      loading="lazy"
      decoding="async"
      className={className}
      onError={() => {
        onUnavailable(normalizedMediaKey(item.image_url));
      }}
    />
  );
}

interface Props {
  continuation?: React.ReactNode;
  /**
   * Render only the graph coverage and handoffs, for a parent section that
   * already names the genus and shows its photographs.
   */
  embedded?: boolean;
}

const DailyGenusFeatureContinuum: React.FC<Props> = ({ continuation, embedded = false }) => {
  const { genus, continuum, continuumStatus } = useDailyGenus();
  const media = React.useMemo(() => homepageHeroMedia(continuum?.media.items ?? [], genus), [continuum, genus]);

  // Photographs whose URL failed to load in this session. They are excluded
  // from later selection so a dead URL cannot occupy a gallery slot.
  const [brokenMedia, setBrokenMedia] = React.useState<Set<string>>(new Set());
  React.useEffect(() => {
    setBrokenMedia(new Set());
  }, [genus]);
  const markBroken = React.useCallback((mediaKey: string) => {
    setBrokenMedia((previous) => {
      if (!mediaKey || previous.has(mediaKey)) return previous;
      const next = new Set(previous);
      next.add(mediaKey);
      return next;
    });
  }, []);

  // The hero is the first approved photograph that has not already failed.
  const hero = React.useMemo(
    () => media.find((item) => !brokenMedia.has(normalizedMediaKey(item.image_url))) ?? null,
    [media, brokenMedia],
  );

  /**
   * Representative species strip: one tile per species, one tile per
   * photograph, hero photograph excluded. A genus whose approved media is
   * dominated by a single well-photographed species therefore cannot fill the
   * gallery with repeats of it.
   */
  const representativeMedia = React.useMemo(
    () =>
      selectRepresentativeMedia(media, {
        limit: 6,
        maxPerTaxon: 1,
        exclude: [
          ...brokenMedia,
          ...(hero ? [normalizedMediaKey(hero.image_url)] : []),
        ],
        // The hero species is already on screen; the strip shows other species.
        excludeTaxa: hero ? [normalizedTaxonKey(hero.scientific_name)] : [],
      }),
    [media, hero, brokenMedia],
  );

  const heroDisplayName = hero ? displayScientificName(hero.scientific_name) : '';
  const heroAuthoredName = hero ? authoredScientificName(hero.scientific_name) : '';
  const knownDomains = continuumStatus === 'ready' && continuum?.genus === genus
    ? continuum.domains.filter(domain => domain.state === 'known' && (domain.nodes || domain.edges))
    : [];
  const atlasHref = featuredTaxonAtlasHref(genus);
  const calyxHref = featuredTaxonCalyxHref(genus);
  const genusProfileHref = featuredTaxonGenusProfileHref(genus);

  if (embedded) {
    return (
      <div className="mt-6" data-testid="featured-genus-evidence">
        {knownDomains.length > 0 && (
          <div className="mb-5 rounded-xl border border-[#d1bd8e] bg-[#f8f0dc] p-5">
            <h3 className="flex items-center gap-2 text-sm text-[#6f5c2a]"><Database size={16} /> Published graph coverage</h3>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {knownDomains.map(item => <EvidenceBadge key={item.domain} item={item} />)}
            </div>
          </div>
        )}
        {continuation && <div data-testid="featured-genus-continuation">{continuation}</div>}
      </div>
    );
  }

  return (
    <section className="bg-[#f3ead4] px-4 py-10 sm:px-6 lg:px-8" aria-labelledby="featured-genus-title">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#806c39]">Genus of the Day · Continuum evidence</p>
            <h2 id="featured-genus-title" className="mt-2 font-serif text-4xl italic text-[#24321f] sm:text-5xl">
              {genus}
            </h2>
          </div>
          <div className="flex flex-wrap gap-2 self-start md:self-auto">
            <Link
              to="/homepage-recovery-preview#featured-genus"
              className="inline-flex items-center gap-2 rounded-lg border border-[#b59a58] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#665321] hover:bg-[#fff7df]"
            >
              Explore the species gallery <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to={atlasHref}
              className="inline-flex items-center gap-2 rounded-lg border border-[#b59a58] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#665321] hover:bg-[#fff7df]"
            >
              Explore in Atlas <Globe2 className="h-3.5 w-3.5" />
            </Link>
            <Link
              to={calyxHref}
              className="inline-flex items-center gap-2 rounded-lg border border-[#b59a58] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#665321] hover:bg-[#fff7df]"
            >
              Ask Calyx <MessageCircle className="h-3.5 w-3.5" />
            </Link>
            <Link
              to={genusProfileHref}
              className="inline-flex items-center gap-2 rounded-lg border border-[#b59a58] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#665321] hover:bg-[#fff7df]"
            >
              Research profile <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="mt-7 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          {hero && (
            <div className="overflow-hidden rounded-xl border border-[#d1bd8e] bg-[#fffaf0]">
              <figure>
                <ContinuumPhotograph
                  item={hero}
                  className="aspect-[4/3] w-full object-cover"
                  onUnavailable={markBroken}
                />
                <figcaption className="border-t border-[#e4d8bb] p-4">
                  {/* Display name is genus + specific epithet; the authored
                      name is preserved below as provenance. */}
                  <p className="font-serif text-xl italic text-[#24321f]">{heroDisplayName}</p>
                  {heroAuthoredName !== heroDisplayName && (
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#8a8062]">
                      Recorded as {heroAuthoredName}
                    </p>
                  )}
                  <p className="mt-2 text-xs leading-5 text-[#5d684c]">
                    Source: {hero.source_name}
                    {hero.license ? ` · ${hero.license}` : ''}
                    {hero.attribution ? ` · ${hero.attribution}` : ' · photographer attribution not supplied by source'}
                  </p>
                </figcaption>
              </figure>
            </div>
          )}
          {knownDomains.length > 0 && (
            <div className="rounded-xl border border-[#d1bd8e] bg-[#f8f0dc] p-5">
              <p className="flex items-center gap-2 text-sm text-[#6f5c2a]"><Database size={16} /> Published graph coverage</p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {knownDomains.map(item => <EvidenceBadge key={item.domain} item={item} />)}
              </div>
            </div>
          )}
        </div>

        {/* Representative species — deduplicated by taxon identity and by
            photograph, so neither a repeated species nor a repeated image can
            dominate the strip. */}
        {representativeMedia.length > 0 && (
          <div className="mt-5 rounded-xl border border-[#d1bd8e] bg-[#fffaf0] p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#806c39]">
              Representative species · approved Continuum media
            </p>
            <p className="mt-2 text-xs leading-5 text-[#747d68]">
              One photograph per species from the approved media the Continuum returned for {genus}.
              This is a sample of what is documented, not a complete species list.
            </p>
            <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {representativeMedia.map((item) => {
                const displayName = displayScientificName(item.scientific_name);
                const authoredName = authoredScientificName(item.scientific_name);
                return (
                  <li key={item.media_id || item.image_url} className="overflow-hidden rounded-lg border border-[#e4d8bb] bg-[#fffdf7]">
                    <ContinuumPhotograph
                      item={item}
                      className="aspect-square w-full object-cover"
                      onUnavailable={markBroken}
                    />
                    <div className="p-2">
                      <p className="font-serif text-sm italic leading-tight text-[#24321f]" title={authoredName}>
                        {displayName}
                      </p>
                      <p className="mt-1 font-mono text-[8px] uppercase leading-4 tracking-[0.1em] text-[#8a8062]">
                        {item.source_name}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* The continuation actions belong to this panel, not to a second band
            beneath it. Two adjacent cream cards read as two separate offers of
            the same genus; one card with a footer reads as one. It is passed in
            rather than built here so each handoff keeps its own governed
            producer and its own tests. */}
        {continuation ? (
          <div className="mt-6 border-t border-[#d1bd8e] pt-5" data-testid="featured-genus-continuation">
            {continuation}
          </div>
        ) : null}
      </div>
    </section>
  );
};

export default DailyGenusFeatureContinuum;
