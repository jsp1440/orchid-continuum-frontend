export const SPECIES_DOSSIER_CALYX_ORIGIN = 'species-dossier-calyx';
/**
 * The Atlas, scoped to one species from a dossier, hands the same subject on to
 * Calyx. It is a separate origin so Calyx can say truthfully where the visitor
 * came from; the subject rules are the dossier's, and its query allowlist is
 * stricter (see `parseSpeciesDossierCalyxContext`).
 */
export const ATLAS_SPECIES_CALYX_ORIGIN = 'atlas-species-calyx';
export const SPECIES_DOSSIER_CALYX_PATH = '/calyx';

export type SpeciesCalyxOrigin =
  | typeof SPECIES_DOSSIER_CALYX_ORIGIN
  | typeof ATLAS_SPECIES_CALYX_ORIGIN;

const SPECIES_CALYX_ORIGINS: ReadonlySet<string> = new Set([
  SPECIES_DOSSIER_CALYX_ORIGIN,
  ATLAS_SPECIES_CALYX_ORIGIN,
]);
/** Every key the Atlas species producer writes. Anything else rejects the arrival. */
const ATLAS_SPECIES_CALYX_KEYS: ReadonlySet<string> = new Set([
  'genus',
  'taxon',
  'origin',
  'context_is_evidence',
]);

const MAX_TAXON_CONTEXT_TEXT = 160;
const UNSAFE_CONTEXT_PUNCTUATION = /[<>{}\\]/;
const SAFE_GENUS = /^[A-Z][A-Za-z-]+$/;
const SAFE_BINOMIAL = /^[A-Z][A-Za-z-]+\s+[a-z][A-Za-z-]+$/;

function hasControlCharacter(value: string): boolean {
  return [...value].some((character) => {
    const code = character.charCodeAt(0);
    return code <= 31 || code === 127;
  });
}

function boundedGenus(value: string | null | undefined): string | null {
  const genus = value?.trim();
  if (!genus || genus.length > MAX_TAXON_CONTEXT_TEXT || !SAFE_GENUS.test(genus)) return null;
  return genus;
}

function boundedSpecies(value: string | null | undefined): string | null {
  const taxon = value?.trim();
  if (
    !taxon ||
    taxon.length > MAX_TAXON_CONTEXT_TEXT ||
    hasControlCharacter(taxon) ||
    UNSAFE_CONTEXT_PUNCTUATION.test(taxon) ||
    !SAFE_BINOMIAL.test(taxon)
  ) {
    return null;
  }
  return taxon;
}

export type SpeciesDossierCalyxContext = {
  origin: SpeciesCalyxOrigin;
  genus: string;
  taxon: string;
  contextIsEvidence: false;
};

export type SpeciesDossierCalyxTurnRouteContext = {
  origin: SpeciesCalyxOrigin;
  featured_taxon: { rank: 'genus'; accepted_name: string };
  taxon: string;
  taxon_source: SpeciesCalyxOrigin;
  taxon_is_evidence: false;
};

/**
 * Parse the direct Species Dossier → Calyx handoff at the trust boundary.
 *
 * The dedicated origin is accepted only when the producer explicitly declares
 * that route context is not evidence. Exact species identity must remain a
 * bounded binomial matching the supplied genus. All other query parameters are
 * ignored, so locality, occurrence, collector/catalogue and dossier-evidence
 * material cannot become part of the accepted Calyx subject context.
 */
export function parseSpeciesDossierCalyxContext(
  search: string | URLSearchParams,
): SpeciesDossierCalyxContext | null {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const origin = params.get('origin') ?? '';
  if (!SPECIES_CALYX_ORIGINS.has(origin) || params.getAll('origin').length !== 1) return null;
  if (params.get('context_is_evidence') !== 'false') return null;
  // The Atlas producer is new and writes exactly four keys. Anything appended to
  // its URL (a cell, a country, an occurrence id) rejects the whole arrival
  // rather than being silently dropped, so a widened producer cannot go unseen.
  if (origin === ATLAS_SPECIES_CALYX_ORIGIN) {
    for (const key of params.keys()) {
      if (!ATLAS_SPECIES_CALYX_KEYS.has(key)) return null;
    }
    for (const key of ATLAS_SPECIES_CALYX_KEYS) {
      if (params.getAll(key).length !== 1) return null;
    }
  }

  const genus = boundedGenus(params.get('genus'));
  const taxon = boundedSpecies(params.get('taxon'));
  if (!genus || !taxon || !taxon.startsWith(`${genus} `)) return null;

  return {
    origin: origin as SpeciesCalyxOrigin,
    genus,
    taxon,
    contextIsEvidence: false,
  };
}

/**
 * Convert the validated dossier handoff into the exact route_context shape
 * Calyx sends with a turn. This deliberately exposes no evidence receipt,
 * occurrence, locality, collector, catalogue, coordinate, confidence, or
 * conclusion field. The exact species is navigation context only.
 */
export function speciesDossierCalyxTurnRouteContext(
  search: string | URLSearchParams,
): SpeciesDossierCalyxTurnRouteContext | null {
  const context = parseSpeciesDossierCalyxContext(search);
  if (!context) return null;

  return {
    origin: context.origin,
    featured_taxon: { rank: 'genus', accepted_name: context.genus },
    taxon: context.taxon,
    taxon_source: context.origin,
    taxon_is_evidence: false,
  };
}

/**
 * Build the direct Species Dossier → Calyx navigation handoff.
 *
 * This producer carries subject identity only: genus + accepted binomial,
 * dedicated origin, and an explicit declaration that route context is not
 * evidence. It intentionally has no input through which locality, coordinates,
 * occurrence/catalogue identifiers, collector data, evidence receipts, or
 * dossier conclusions could be serialized into the URL.
 *
 * The Calyx consumer must independently recognise this dedicated origin before
 * treating `taxon` as route context; this producer alone grants no evidentiary
 * or scientific status to the subject.
 */
export function speciesDossierCalyxHref(input: {
  genus: string | null | undefined;
  taxon: string | null | undefined;
}): string | null {
  return speciesCalyxHref({ ...input, origin: SPECIES_DOSSIER_CALYX_ORIGIN });
}

/**
 * The same subject-only handoff for any governed species origin. The Atlas
 * species view uses it with `ATLAS_SPECIES_CALYX_ORIGIN`; nothing the Atlas
 * holds (cells, counts, countries, records) has an input here.
 */
export function speciesCalyxHref(input: {
  genus: string | null | undefined;
  taxon: string | null | undefined;
  origin: SpeciesCalyxOrigin;
}): string | null {
  if (!SPECIES_CALYX_ORIGINS.has(input.origin)) return null;
  const genus = boundedGenus(input.genus);
  const taxon = boundedSpecies(input.taxon);
  if (!genus || !taxon || !taxon.startsWith(`${genus} `)) return null;

  const params = new URLSearchParams();
  params.set('genus', genus);
  params.set('taxon', taxon);
  params.set('origin', input.origin);
  params.set('context_is_evidence', 'false');
  return `${SPECIES_DOSSIER_CALYX_PATH}?${params.toString()}`;
}
