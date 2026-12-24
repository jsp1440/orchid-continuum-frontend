import { describe, expect, it } from 'vitest';
import { featuredRotation, readFeaturedSelection } from './featuredPhotoPages';

/**
 * Fixtures shaped like oc.featured-genus.selection.v1 (contract 1.0.0, a backend draft with no
 * mounted route). Names, ids and credits are invented test fixtures, not scientific evidence.
 */
const tile = (position: number, epithet: string, role: 'hero' | 'tile' = 'tile') => ({
  position, role, scientific_name: `Ophrys ${epithet}`, accepted_taxon_ref: `taxon:${100 + position}`,
  dossier: { ref: `calyx:${200 + position}`, name: `Ophrys ${epithet}`, path: `/api/platform/species/calyx:${200 + position}/dossier?name=Ophrys%20${epithet}` },
  photo: {
    media_id: `oc-image:${position}`, image_url: `https://example.org/${epithet}.jpg`, license: 'CC BY 4.0',
    licence_name: 'CC BY 4.0', licence_url: 'https://creativecommons.org/licenses/by/4.0/',
    attribution: `Fixture photographer ${epithet}`, source_name: 'Test fixture; not scientific evidence',
    identification: { verification: 'source_name', verification_label: 'Fixture label', expert_verified: false },
  },
  appearance_in_window: 1,
});
const selection = () => ({
  schema: 'oc.featured-genus.selection.v1', contract_version: '1.0.0', generated_for_epoch_seconds: 1_000_000,
  display_state: 'ready', is_scientific_evidence: false,
  policy: { candidates: ['Ophrys'], window_seconds: 43200, slot_seconds: 45, slots_per_window: 960, positions: 10, prefetch_lead_seconds: 900, min_eligible_species: 1 },
  window: { index: 23, started_at: 'fixture', ends_at: 'fixture', started_epoch_seconds: 993_600, ends_epoch_seconds: 1_036_800, seconds_remaining: 36_800 },
  genus: { name: 'Ophrys', scheduled: 'Ophrys', source: 'scheduled', validation: null, considered: [], override: { status: 'none' } },
  rotation: {
    slot_index: 142, slot_started_at: 'fixture', slot_ends_at: 'fixture', slot_ends_epoch_seconds: 1_000_035,
    eligible_species_count: 3, catalog_snapshot: { image_link_run_id: 1, identity_run_id: 1 },
    hero: tile(0, 'prima', 'hero'), tiles: [tile(1, 'secunda'), tile(2, 'tertia'), null, null, null, null, null, null, null],
    species_per_slot: 3, unfilled_positions: 7, slots_until_every_species_shown: 1,
    excluded_species_by_reason: {}, excluded_species: [], excluded_species_truncated: false,
  },
  next: { window_index: 24, starts_at: 'fixture', scheduled_genus: 'Ophrys', genus: 'Ophrys', source: 'scheduled', validation: null, considered: [], override: { status: 'none' }, prefetch: { lead_seconds: 900, due: false, ready: true } },
});

describe('readFeaturedSelection', () => {
  it('takes the server frame as given: slot timing, hero, nine positions and the dossier link', () => {
    const frame = readFeaturedSelection(selection());
    if (frame.state !== 'ready') throw new Error('expected a ready frame');
    expect(frame.genus).toBe('Ophrys');
    expect(frame.slotEndsEpochSeconds).toBe(1_000_035);
    expect(frame.tiles).toHaveLength(9);
    expect(frame.tiles.map(entry => entry?.media.scientific_name ?? null)).toEqual(['Ophrys secunda', 'Ophrys tertia', null, null, null, null, null, null, null]);
    expect(frame.hero.acceptedTaxonRef).toBe('taxon:100');
    expect(frame.hero.dossier).toEqual({ ref: 'calyx:200', name: 'Ophrys prima', path: '/api/platform/species/calyx:200/dossier?name=Ophrys%20prima' });
    expect(frame.hero.media).toMatchObject({ source_name: 'Test fixture; not scientific evidence', license: 'CC BY 4.0', attribution: 'Fixture photographer prima' });
    expect(frame.next).toEqual({ genus: 'Ophrys', prefetchDue: false, prefetchReady: true });
    expect(featuredRotation(frame)).toEqual({ intervalMs: 45_000, definedBy: 'server_contract' });
  });
  it('uses the server slot length when it differs, and the labelled client default without a frame', () => {
    const payload = selection(); payload.policy.slot_seconds = 60;
    expect(featuredRotation(readFeaturedSelection(payload))).toEqual({ intervalMs: 60_000, definedBy: 'server_contract' });
    expect(featuredRotation()).toEqual({ intervalMs: 45_000, definedBy: 'client_default' });
    expect(featuredRotation({ state: 'unavailable' })).toEqual({ intervalMs: 45_000, definedBy: 'client_default' });
  });
  it('empties a tile that cannot be shown with its source and licence, without moving the others', () => {
    const payload = selection();
    (payload.rotation.tiles[0] as ReturnType<typeof tile>).photo.license = ' ';
    const frame = readFeaturedSelection(payload);
    if (frame.state !== 'ready') throw new Error('expected a ready frame');
    expect(frame.tiles[0]).toBeNull();
    expect(frame.tiles[1]?.media.scientific_name).toBe('Ophrys tertia');
  });
  it.each([
    ['another schema', (p: ReturnType<typeof selection>) => { p.schema = 'oc.featured-genus.selection.v2'; }],
    ['another contract version', (p: ReturnType<typeof selection>) => { p.contract_version = '2.0.0'; }],
    ['display_state unavailable', (p: ReturnType<typeof selection>) => { p.display_state = 'unavailable'; }],
    ['claimed as scientific evidence', (p: ReturnType<typeof selection>) => { (p as { is_scientific_evidence: boolean }).is_scientific_evidence = true; }],
    ['fewer than nine positions', (p: ReturnType<typeof selection>) => { p.rotation.tiles.pop(); }],
    ['a hero without a source', (p: ReturnType<typeof selection>) => { (p.rotation.hero.photo as { source_name: string | null }).source_name = null; }],
    ['a bare-integer taxon reference', (p: ReturnType<typeof selection>) => { p.rotation.hero.accepted_taxon_ref = '100'; }],
    ['a dossier path that is not for its own reference', (p: ReturnType<typeof selection>) => { p.rotation.hero.dossier.path = '/api/platform/species/calyx:999/dossier?name=Ophrys%20prima'; }],
    ['a null genus', (p: ReturnType<typeof selection>) => { (p.genus as { name: string | null }).name = null; }],
  ])('keeps the last valid frame (unavailable) for %s', (_label, corrupt) => {
    const payload = selection(); corrupt(payload);
    expect(readFeaturedSelection(payload)).toEqual({ state: 'unavailable' });
  });
  it('is unavailable for anything that is not an object', () => {
    for (const value of [null, undefined, 'x', 1, []]) expect(readFeaturedSelection(value)).toEqual({ state: 'unavailable' });
  });
});
