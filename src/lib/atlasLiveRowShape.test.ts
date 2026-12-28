// @vitest-environment jsdom
/**
 * The Atlas scoped to one species, on rows shaped like the live public feed.
 *
 * On 2026-12-24 all 1,486 public rows read for Vanilla, Catasetum, Epidendrum and Paphiopedilum
 * carried the genus in lower case and an authored scientific name. The contract fixture carries
 * neither, so a species view that found nothing on live data still passed on the fixture, and the
 * Atlas said "No public record of this species" about species that have records.
 *
 * SYNTHETIC ROWS: only the shape is taken from the feed; cells and ids are invented.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const curated = vi.hoisted(() => ({ species: [] as unknown[] }));
vi.mock('./supabase', () => ({
  supabase: {
    from: (table: string) => {
      const query: Record<string, unknown> = {};
      for (const method of ['select', 'order', 'not', 'limit', 'range', 'eq']) query[method] = () => query;
      query.then = (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ data: table === 'species' ? curated.species : [], error: null }).then(resolve);
      return query;
    },
  },
}));

import {
  applyAtlasFilters,
  fetchAtlasGenusPoints,
  fetchAtlasGenusSample,
  resetOrchidContinuumCaches,
} from '@/lib/orchidContinuum';
import { atlasCardSpeciesHref } from './atlasCardNavigation';
import { atlasSensitivityResolution, resolveAtlasLocation } from '@/lib/atlasLocalitySafety';

type Row = { taxonomy_id?: unknown; accepted_name?: string; scientific_name: string; genus: string | null; species: string | null };
const ROWS: Row[] = [
  { scientific_name: 'Vanilla planifolia Andrews', genus: 'vanilla', species: 'planifolia' },
  { scientific_name: 'Vanilla planifolia Andrews', genus: 'Vanilla', species: 'planifolia' },
  { scientific_name: 'Vanilla mexicana Mill.', genus: 'vanilla', species: 'mexicana' },
  { scientific_name: 'Vanilla × tahitensis J.W.Moore', genus: 'vanilla', species: null },
  { scientific_name: 'Vanilla × tahitensis J.W.Moore', genus: 'vanilla', species: 'tahitensis' },
  { scientific_name: 'Vanilla x tahitensis', genus: 'vanilla', species: 'tahitensis' },
  { scientific_name: 'Vanilla nothosp. tahitensis', genus: 'vanilla', species: 'tahitensis' },
  { scientific_name: 'Vanilla planifolia × V. pompona', genus: 'vanilla', species: 'planifolia' },
];

function serve(rows: Row[], cellDeg = 1, source = 'public.orchid_occurrence') {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
    schema: 'oc.atlas-public-occurrences.v1', source,
    total: null, offset: 0, scanned: rows.length, next_offset: null,
    items: rows.map((row, i) => ({
      id: String(i + 1), accepted_name: null, ...row, assessment_resolved: false,
      location: { cell_lat: 1.5 + i, cell_lng: 2.5, cell_deg: cellDeg, reason: 'synthetic', notice: 'synthetic' },
    })),
  }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
}

async function points(rows: Row[] = ROWS, genus = 'Vanilla') {
  serve(rows);
  return (await fetchAtlasGenusSample(genus, new AbortController().signal))!.points;
}
const found = async (species: string) =>
  applyAtlasFilters(await points(), { species: [species] }).map((p) => p.id);

afterEach(() => {
  curated.species = [];
  resetOrchidContinuumCaches();
  vi.unstubAllGlobals();
});

describe('species scope on live-shaped rows', () => {
  it('finds a species whose rows carry the genus in lower case', async () => {
    expect(await found('Vanilla planifolia')).toEqual(['1', '2']);
  });

  it('writes the genus with its capital, so the record card names and links the species correctly', async () => {
    expect((await points()).slice(0, 3).map((p) => [p.genus, p.canonicalName])).toEqual([
      ['Vanilla', 'Vanilla planifolia'],
      ['Vanilla', 'Vanilla planifolia'],
      ['Vanilla', 'Vanilla mexicana'],
    ]);
  });

  it('never counts another species, an unrecorded species, or a hybrid under a species name', async () => {
    expect(await found('Vanilla mexicana')).toEqual(['3']);
    expect(await found('Vanilla albida')).toEqual([]);
    expect(await found('Vanilla tahitensis')).toEqual([]);
  });

  it.each(['Vanilla tahitensis Moore', 'Vanilla × tahitensis Moore'])(
    'keeps the threatened-species protection of a curated species for a row named %s', async (scientific_name) => {
      curated.species = [{ id: 'curated-1', genus: 'Vanilla', epithet: 'tahitensis', scientific_name: 'Vanilla tahitensis', iucn_code: 'CR' }];
      resetOrchidContinuumCaches();
      serve([{ scientific_name, genus: 'vanilla', species: 'tahitensis' }], 0.1);
      const [point] = (await fetchAtlasGenusPoints('Vanilla')).points;
      expect(atlasSensitivityResolution(point)).toBe('assessed-threatened');
      expect(resolveAtlasLocation(point, 'public').policy.reason).toBe('iucn-threatened');
    });

  it.each([
    ['×brassocattleya', '×Brassocattleya'],
    ['x brassocattleya', 'x Brassocattleya'],
    ['x Brassocattleya', 'x Brassocattleya'],
    ['xylobium', 'Xylobium'],
  ])('capitalises the genus %s as %s, keeping a hybrid sign', async (raw, written) => {
    const [point] = await points([{ scientific_name: raw, genus: raw, species: null }], raw);
    expect(point.genus).toBe(written);
  });
});

describe('Calyx Atlas record to dossier', () => {
  it('keeps the selected taxonomy candidate without sending occurrence, locality or source data', async () => {
    const [point] = await points([{ ...ROWS[0], taxonomy_id: '773' }]);
    expect(atlasCardSpeciesHref(point.canonicalName, '999', point.dossierCandidate))
      .toBe('/species/Vanilla%20planifolia?name=Vanilla%20planifolia&dossierCandidate=773');
    expect(point.locality).toBeUndefined();
  });

  it('never infers a candidate from untrusted ids, conflicting names or hybrids', async () => {
    const rows = [
      ...[undefined, '0', '1/2', '773&lat=1', '1'.repeat(19), 773].map(taxonomy_id => ({ ...ROWS[0], taxonomy_id })),
      { ...ROWS[0], taxonomy_id: '773', accepted_name: 'Vanilla mexicana' },
      { ...ROWS[0], taxonomy_id: '773', scientific_name: 'Vanilla mexicana' },
      { ...ROWS[7], taxonomy_id: '773' },
    ];
    const mapped = await points(rows);
    expect(mapped).toHaveLength(rows.length);
    for (const point of mapped) expect(point.dossierCandidate).toBeUndefined();
  });

  it('does not carry numeric ids across source namespaces', async () => {
    serve([{ ...ROWS[0], taxonomy_id: '773' }], 1, 'other');
    const load = await fetchAtlasGenusPoints('Vanilla');
    expect(load.points[0].dossierCandidate).toBeUndefined();
  });
});
