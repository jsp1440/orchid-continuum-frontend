/**
 * Gallery: the protected-record rule the Atlas record card follows.
 *
 * An occurrence photograph reaches the public gallery with its source record
 * link only when the occurrence's OWN assessment says it is not threatened.
 * The gallery used to take the assessment from the linked species row (often
 * absent) and ignore the occurrence's iucn_code / assessment_resolved, so a
 * threatened or unresolved record that still carried a media_url would be
 * shown with a link to its source record. Every value here is SYNTHETIC.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => {
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'order', 'not', 'limit', 'range', 'eq', 'in', 'or']) query[method] = () => query;
  query.then = (resolve: (value: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve);
  return { supabase: { from: () => query } };
});

import { fetchOrchidImageLibrary, resetOrchidContinuumCaches } from './orchidContinuum';

const location = {
  cell_lat: 1.05, cell_lng: 2.05, cell_deg: 0.1, cell_km: 11, generalised: true,
  reason: 'public-precision', notice: 'Location generalised to about 11 km for public display.',
};

function occurrence(id: string, extra: Record<string, unknown>) {
  return {
    id, scientific_name: 'Cattleya fixture', genus: 'Cattleya', species: 'fixture',
    country: 'Testland', source_dataset: 'gbif_occurrence', source_record_id: `src-${id}`,
    media_url: `https://media.test/${id}.jpg`, verified: false, conservation_status: null,
    iucn_code: null, assessment_resolved: true, location, ...extra,
  };
}

const ITEMS = [
  occurrence('lc', { iucn_code: 'LC' }),
  occurrence('en', { iucn_code: 'EN' }),
  occurrence('status-vu', { conservation_status: 'Vulnerable' }),
  occurrence('unresolved', { assessment_resolved: false }),
  // No assessment and no assessment_resolved field at all: unresolved, so protected.
  occurrence('missing', { assessment_resolved: undefined }),
  // Resolved by the server with no IUCN code: not threatened, so shown.
  occurrence('resolved-no-code', {}),
];

beforeEach(() => {
  resetOrchidContinuumCaches();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/curated-occurrences')) {
      return new Response(JSON.stringify({ total: 0, items: [] }), { status: 200 });
    }
    return new Response(JSON.stringify({
      total: ITEMS.length, offset: 0, limit: 1000, scanned: ITEMS.length, returned: ITEMS.length,
      next_offset: null, items: ITEMS,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('fetchOrchidImageLibrary and protected occurrence records', () => {
  it('keeps only the occurrence photograph whose own assessment is not threatened, with its source record', async () => {
    const assets = await fetchOrchidImageLibrary();
    const atlas = assets.filter((asset) => asset.id.startsWith('atlas:'));
    expect(atlas.map((asset) => asset.id)).toEqual(['atlas:lc', 'atlas:resolved-no-code']);
    expect(atlas[0]).toMatchObject({ iucnCode: 'LC', sourceRecordId: 'src-lc', source: 'gbif_occurrence' });
    const everything = JSON.stringify(assets);
    for (const protectedId of ['en', 'status-vu', 'unresolved', 'missing']) {
      expect(everything).not.toContain(`src-${protectedId}`);
      expect(everything).not.toContain(`media.test/${protectedId}.jpg`);
    }
  });
});
