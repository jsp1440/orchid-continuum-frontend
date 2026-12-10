import type { AtlasFilterState } from '@/lib/orchidContinuum';
import { speciesPageHref } from '@/lib/speciesDossier';
import { resolveSpeciesDossierCanonicalSubject } from '@/lib/speciesDossierAtlasNavigation';
import {
  ATLAS_SPECIES_CALYX_ORIGIN,
  speciesCalyxHref,
} from '@/lib/speciesDossierCalyxNavigation';

/**
 * The Atlas scoped to one species, as reached from a Species Dossier
 * (`/atlas?species=<Genus epithet>`).
 *
 * The scope exists only when exactly one species is filtered and it is a
 * bounded canonical binomial (the dossier's own rule, reused). Anything else is
 * not a species scope and the Atlas behaves as before.
 *
 * Nothing here reads a coordinate. The scope counts the public points the Atlas
 * already generalised to grid-cell centres (`toPublicAtlasOccurrence`), so a
 * "cell" below is a public generalised cell, never a record location.
 */
export interface AtlasSpeciesScope {
  genus: string;
  taxon: string;
}

export function atlasSpeciesScope(
  filters: Pick<AtlasFilterState, 'species' | 'genera'>,
): AtlasSpeciesScope | null {
  const species = filters.species ?? [];
  if (species.length !== 1) return null;
  const subject = resolveSpeciesDossierCanonicalSubject({ acceptedName: species[0] });
  if (!subject) return null;
  // A genus filter that names a different genus contradicts the species; the
  // page shows whatever the filters select, but it is not a species scope.
  const genera = filters.genera ?? [];
  if (genera.length > 0 && !genera.some((g) => g.toLowerCase() === subject.genus.toLowerCase())) {
    return null;
  }
  return { genus: subject.genus, taxon: subject.taxon };
}

/**
 * The genera the Atlas must load for the current filters. A species scope
 * loads its own genus through the server-side genus filter, so a species is
 * found among all of its genus' public records rather than only in whatever
 * share of the whole table the first pages happen to hold.
 */
export function atlasGeneraToLoad(
  filters: Pick<AtlasFilterState, 'species' | 'genera'>,
): string[] {
  const genera = filters.genera ?? [];
  if (genera.length > 0) return genera;
  const scope = atlasSpeciesScope(filters);
  return scope ? [scope.genus] : [];
}

export interface AtlasScopedCellSummary {
  records: number;
  cells: number;
}

/** Public records and the distinct public generalised cells they fall in. */
export function summarizeScopedCells(
  points: ReadonlyArray<{ lat: number; lng: number }>,
): AtlasScopedCellSummary {
  const cells = new Set<string>();
  let records = 0;
  for (const point of points) {
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
    records += 1;
    cells.add(`${point.lat.toFixed(4)},${point.lng.toFixed(4)}`);
  }
  return { records, cells: cells.size };
}

/** Ask Calyx about the scoped species: the subject only, as non-evidence. */
export function atlasSpeciesCalyxHref(scope: AtlasSpeciesScope): string | null {
  return speciesCalyxHref({
    genus: scope.genus,
    taxon: scope.taxon,
    origin: ATLAS_SPECIES_CALYX_ORIGIN,
  });
}

/**
 * Back to the species' dossier. The Atlas holds no dossier id, so the link is
 * addressed by name and carries the name, which the dossier page resolves and
 * confirms (the same form the Featured Genus tiles use).
 */
export function atlasSpeciesDossierHref(scope: AtlasSpeciesScope): string {
  return speciesPageHref(scope.taxon, scope.taxon);
}
