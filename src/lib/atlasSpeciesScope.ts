import type { AtlasFilterState } from '@/lib/orchidContinuum';
import { speciesPageHrefForMedia } from '@/lib/speciesDossier';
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
 * confirms (the same form the Featured Genus tiles use). A record this visitor
 * already opened for the species may be passed as the candidate to confirm.
 */
export function atlasSpeciesDossierHref(scope: AtlasSpeciesScope, openedRecord: string | null = null): string {
  return speciesPageHrefForMedia(scope.taxon, openedRecord);
}

/**
 * The canonical species a direct Atlas address names, or null.
 *
 * Accepts the forms a visitor or another page may use for one species: the
 * `/atlas/<species>` path segment (`Vanilla%20albida`, `vanilla-albida`,
 * `Vanilla_albida`) and a `?species=` value in any case or with `_`/`+` for the
 * space. The result is `Genus epithet` with the genus capitalised and the
 * epithet lower-case (both are written that way by the code), then held to the
 * dossier's own bounded-binomial rule. Anything else (an id, one word, three
 * words, a hybrid sign) is null: no species is guessed.
 *
 * Hyphens are read as the space only when the value has no space at all (slug
 * form), so an epithet such as `nidus-avis` survives the query form.
 */
export function canonicalAtlasSpeciesName(raw: string | null | undefined): string | null {
  let text = String(raw ?? '').replace(/[_+]/g, ' ').trim();
  if (!text || text.length > 180) return null;
  if (!/\s/.test(text)) text = text.replace(/-+/g, ' ');
  const words = text.split(/\s+/);
  if (words.length !== 2) return null;
  const [genus, epithet] = words;
  const candidate = `${genus.charAt(0).toUpperCase()}${genus.slice(1).toLowerCase()} ${epithet.toLowerCase()}`;
  return resolveSpeciesDossierCanonicalSubject({ acceptedName: candidate })?.taxon ?? null;
}

/**
 * Where a direct Atlas address for one species should land, or null when it
 * already is the canonical address (or names no species).
 *
 * `/atlas/<species>` and a non-canonical single `?species=` both go to
 * `/atlas?species=<Genus epithet>`, the address the Species Dossier writes, so
 * every way in opens the same species scope. Other query keys are kept. An
 * explicit `?species=` wins over the path segment. A value with several species
 * (`a|b`) is a filter, not a scope, and is left alone.
 */
export function atlasCanonicalSpeciesLocation(
  pathSpecies: string | null | undefined,
  search: string,
): string | null {
  const params = new URLSearchParams(search);
  const queried = params.get('species');
  if (pathSpecies !== undefined && pathSpecies !== null) {
    if (queried === null) {
      const canonical = canonicalAtlasSpeciesName(pathSpecies);
      if (!canonical) return null;
      params.set('species', canonical);
    } else if (!queried.includes('|')) {
      const canonical = canonicalAtlasSpeciesName(queried);
      if (canonical) params.set('species', canonical);
    }
    return `/atlas?${params.toString()}`;
  }
  if (queried === null || queried.includes('|') || params.getAll('species').length !== 1) return null;
  const canonical = canonicalAtlasSpeciesName(queried);
  if (!canonical) return null;
  params.set('species', canonical);
  const next = params.toString();
  return next === search.replace(/^\?/, '') ? null : `/atlas?${next}`;
}
