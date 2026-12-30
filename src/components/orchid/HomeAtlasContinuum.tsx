import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Globe2, MessageCircle } from 'lucide-react';
import { useDailyGenus } from '@/lib/dailyGenusContext';
import {
  featuredTaxonAtlasHref,
  featuredTaxonCalyxHref,
  featuredTaxonMatrixHref,
} from '@/lib/featuredTaxonNavigation';
import { resolveAtlasLocation, UNRESOLVED_FLOOR_DEG } from '@/lib/atlasLocalitySafety';
import { fetchAtlasGenusSample, type AtlasOccurrencePoint } from '@/lib/orchidContinuum';
import AtlasMiniMap, { isValidLatLng } from './AtlasMiniMap';

/** One geographic question, using the canonical public occurrence client. */
const HomeAtlasContinuum: React.FC = () => {
  const { genus } = useDailyGenus();
  const [view, setView] = useState<{ genus: string; points: AtlasOccurrencePoint[] }>({ genus: '', points: [] });
  const atlasHref = featuredTaxonAtlasHref(genus);
  const matrixHref = featuredTaxonMatrixHref(genus);
  const calyxHref = featuredTaxonCalyxHref(genus);

  useEffect(() => {
    const controller = new AbortController();
    setView({ genus, points: [] });
    void fetchAtlasGenusSample(genus, controller.signal).then(sample => {
      if (controller.signal.aborted) return;
      const points = (sample?.points ?? []).filter(p => isValidLatLng(p.lat, p.lng)).map(point => {
        if ((point.publicCellDeg ?? 0) >= UNRESOLVED_FLOOR_DEG) return point;
        const { lat, lng, policy } = resolveAtlasLocation(point, 'public', UNRESOLVED_FLOOR_DEG);
        return { ...point, lat, lng, publicCellDeg: policy.cellDeg };
      });
      setView({ genus, points });
    }).catch(() => {
      if (!controller.signal.aborted) setView({ genus, points: [] });
    });
    return () => controller.abort();
  }, [genus]);

  const points = view.genus === genus ? view.points : [];
  return (
    <section id="home-atlas" className="border-y border-white/10 bg-[#102018] text-[#f5f0e8]">
      <div className="mx-auto grid max-w-[1300px] gap-7 px-6 py-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:px-10">
        <div>
          <p className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-[#d4b34a]"><Globe2 className="h-4 w-4" /> Living Atlas</p>
          <h2 className="mt-3 font-serif text-3xl leading-tight sm:text-4xl">Occurrence records for <i className="text-[#d4b34a]">{genus}</i></h2>
          {points.length > 0 && <p className="mt-4 text-sm leading-6 text-[#c4ccbd]">{points.length} mapped {points.length === 1 ? 'record' : 'records'}. Locations are generalized to protect sensitive sites.</p>}
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to={atlasHref} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#d4b34a]/50 px-5 text-sm text-[#ead28c]">Explore {genus} in Atlas <ArrowRight className="h-4 w-4" /></Link>
            <Link to={calyxHref} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/20 px-5 text-sm text-[#eee4d1]"><MessageCircle className="h-4 w-4" /> Ask Calyx about {genus}</Link>
          </div>
          <Link to={matrixHref} className="mt-3 inline-block underline">Inspect {genus} relationships</Link>
        </div>
        {points.length > 0 && <div aria-label={`${genus} occurrence map`}>
          <p className="mb-2 text-sm">
            <span aria-hidden="true" className="mr-2 inline-block h-2 w-2 rounded-full bg-[#c9a24a]" />
            Orchid occurrence. Tap or hover over a dot for its species and country.
          </p>
          <AtlasMiniMap pointColor="#c9a24a" points={points} title={`${genus} · recorded observations`} atlasHref={atlasHref} cap={500} />
        </div>}
      </div>
    </section>
  );
};
export default HomeAtlasContinuum;
