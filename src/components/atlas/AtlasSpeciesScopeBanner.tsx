import { Link } from 'react-router-dom';
import {
  atlasSpeciesCalyxHref,
  atlasSpeciesDossierHref,
  summarizeScopedCells,
  type AtlasSpeciesScope,
} from '@/lib/atlasSpeciesScope';
import { openedDossierRecord } from '@/lib/openedDossierRecord';

export type AtlasScopeLoad = 'loading' | 'ok' | 'partial' | 'failed';

/**
 * States what the Atlas is showing when it is scoped to one species, and the
 * two ways on: back to the dossier, or on to Calyx with the species as
 * navigation context. Counts are of public generalised cells; no coordinate,
 * place name or record id is rendered here.
 */
export default function AtlasSpeciesScopeBanner({
  scope,
  points,
  load,
  capped,
}: {
  scope: AtlasSpeciesScope;
  points: ReadonlyArray<{ lat: number; lng: number }>;
  load: AtlasScopeLoad;
  capped: boolean;
}) {
  const summary = summarizeScopedCells(points);
  const calyxHref = atlasSpeciesCalyxHref(scope);
  const dossierHref = atlasSpeciesDossierHref(scope, openedDossierRecord(scope.taxon));

  let state: 'loading' | 'unavailable' | 'none_in_records_read' | 'present';
  if (load === 'loading') state = 'loading';
  else if (load === 'failed') state = 'unavailable';
  else if (summary.records === 0) state = load === 'ok' && !capped ? 'none_in_records_read' : 'unavailable';
  else state = 'present';

  return (
    <section
      aria-label="Atlas species scope"
      data-testid="atlas-species-scope"
      data-scope-state={state}
      className="rounded-2xl border border-[#c9a24a]/35 bg-[#0a0d1c]/80 p-4 text-[13px] leading-relaxed text-[#ead28c]"
    >
      <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-[#c9a24a]">Atlas · scoped to one species</p>
      <p className="mt-1 text-[#faf7f2]">
        <i>{scope.taxon}</i>
      </p>
      <p data-testid="atlas-species-scope-summary" className="mt-1">
        {state === 'loading' && 'Reading the public records of this genus.'}
        {state === 'unavailable' &&
          (load === 'failed'
            ? 'The occurrence service could not be read. Nothing is concluded about where this species occurs.'
            : 'Not every record of this genus could be read, and none read so far is this species. That is a gap in the read, not absence.')}
        {state === 'none_in_records_read' &&
          'No public record of this species was among the records read. That is a statement about the Atlas, not evidence that the species does not occur.'}
        {state === 'present' &&
          `${summary.records.toLocaleString()} public record${summary.records === 1 ? '' : 's'} in ${summary.cells.toLocaleString()} generalised grid cell${summary.cells === 1 ? '' : 's'}${load === 'partial' || capped ? ' among the records read so far (incomplete)' : ''}.`}
      </p>
      <p className="mt-1 text-[12px] text-[#cfc8b8]/80">
        Public generalised cells only: no exact coordinates and no locality text are shown. Threatened taxa are never placed in a cell finer than their own public cell.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          to={dossierHref}
          className="inline-flex items-center rounded-full border border-[#c9a24a]/60 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#c9a24a] hover:bg-[#c9a24a]/10"
        >
          Back to the Species Dossier
        </Link>
        {calyxHref && (
          <Link
            to={calyxHref}
            className="inline-flex items-center rounded-full bg-[#c9a24a] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#14140a] hover:bg-[#deb866]"
          >
            Ask Calyx about this species
          </Link>
        )}
      </div>
    </section>
  );
}
