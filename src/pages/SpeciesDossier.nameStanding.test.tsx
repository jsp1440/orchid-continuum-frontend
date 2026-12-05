// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpeciesDossierEnvelope } from '@/lib/speciesDossier';

/**
 * Arriving from a Featured Genus tile: the dossier renders the accepted name the server gave, shows a
 * followed synonym as a synonym, and an unconfirmed identity is an explicit state with a next step.
 * The synonym, the unconfirmed name and the ids are invented fixtures; none is a taxonomic statement.
 */

const mocks = vi.hoisted(() => ({
  fetchSpeciesById: vi.fn(),
  fetchMycorrhizal: vi.fn(),
  fetchSpeciesDossier: vi.fn(),
  resolveFederatedSpecies: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', async () => {
  const actual = await vi.importActual<typeof import('@/contexts/AuthContext')>('@/contexts/AuthContext');
  return { ...actual, useAuth: () => ({ session: null }) };
});
vi.mock('@/lib/ocBackend', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ocBackend')>('@/lib/ocBackend');
  return { ...actual, fetchSpeciesById: mocks.fetchSpeciesById, fetchMycorrhizal: mocks.fetchMycorrhizal };
});
vi.mock('@/lib/speciesPublicRecord', () => ({
  fetchSpeciesPublicRecord: (id: string, _name: string | null, signal?: AbortSignal) =>
    mocks.fetchSpeciesById(id, signal),
}));
vi.mock('@/lib/speciesDossier', async () => {
  const actual = await vi.importActual<typeof import('@/lib/speciesDossier')>('@/lib/speciesDossier');
  return {
    ...actual,
    fetchSpeciesDossier: mocks.fetchSpeciesDossier,
    resolveFederatedSpecies: mocks.resolveFederatedSpecies,
  };
});
vi.mock('@/features/species-gallery/SpeciesPhotoGallery', () => ({
  default: ({ taxonId, speciesName }: { taxonId: string; speciesName: string }) => (
    <div data-testid="gallery-stub">{`${taxonId}|${speciesName}`}</div>
  ),
}));

const { default: SpeciesDossier } = await import('@/pages/SpeciesDossier');

const section = { state: 'unavailable', summary: null, items: [], receipts: [], unavailable_reason: null } as const;

function dossier(synonyms: string[]): SpeciesDossierEnvelope {
  const sections = Object.fromEntries(
    [
      'nomenclature', 'protologue', 'type_material', 'historical_media', 'living_media', 'morphology',
      'distribution', 'ecology', 'phenology', 'pollinators', 'mycorrhizae', 'conservation', 'literature',
      'cultivation', 'knowledge_graph', 'calyx_narrative', 'research_gaps',
    ].map((k) => [k, { ...section }]),
  );
  return {
    contract_version: 'oc-species-dossier-v1',
    generated_at: '2026-11-23T00:00:00Z',
    identity: {
      taxon_id: '18346',
      display_name: 'Cattleya labiata',
      full_scientific_name: 'Cattleya labiata Lindl.',
      accepted_name: 'Cattleya labiata',
      authorship: 'Lindl.',
      rank: 'species',
      genus: 'Cattleya',
      specific_epithet: 'labiata',
      taxonomic_status: 'accepted',
      synonyms,
    },
    ...sections,
    atlas: {
      contract_version: 'oc-species-atlas-v1',
      taxon_id: '18346',
      generated_at: '2026-11-23T00:00:00Z',
      layers: [],
      unavailable_layers: [],
      provenance: [],
    },
    related_species: [],
    matrix_url: '',
    partner_references: [],
    provenance: [],
  } as SpeciesDossierEnvelope;
}

const tileHref = (name: string, candidate = '18346') =>
  `/species/${encodeURIComponent(name)}?name=${encodeURIComponent(name)}&dossierCandidate=${candidate}`;
function renderPage(entry: string) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/species/:slug" element={<SpeciesDossier />} />
        <Route path="/species" element={<p>Species search</p>} />
      </Routes>
    </MemoryRouter>,
  );
}
const named = (name: string): SpeciesDossierEnvelope => ({
  ...dossier([]),
  identity: { ...dossier([]).identity, accepted_name: name, display_name: name, full_scientific_name: name },
});

beforeEach(() => {
  mocks.fetchSpeciesById.mockReset().mockResolvedValue(null);
  mocks.fetchMycorrhizal.mockReset().mockResolvedValue({ status: 404, partners: [] });
  mocks.fetchSpeciesDossier.mockReset();
  mocks.resolveFederatedSpecies.mockReset().mockResolvedValue({
    status: 'unresolved', incoming_name: null, matched_name: null, match_state: 'none', taxon_id: null,
    canonical_dossier_url: null, candidates: [], partner_slug: null, reciprocal_source_url: null,
    explanation: 'No federated match.',
  });
});
afterEach(cleanup);

describe('species dossier name standing on arrival from a Featured Genus tile', () => {
  it('reads the dossier by the taxon reference the tile carried and names the accepted name', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier(['Cattleya vetus']));
    renderPage(tileHref('Cattleya labiata'));
    const standing = await screen.findByTestId('dossier-name-standing');
    expect(mocks.fetchSpeciesDossier.mock.calls[0][0]).toBe('18346');
    expect(standing.getAttribute('data-name-standing')).toBe('accepted');
    expect(standing.textContent).toContain('Accepted name: Cattleya labiata.');
    expect(screen.getByTestId('dossier-synonyms').textContent).toContain('Synonyms recorded: Cattleya vetus.');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cattleya labiata');
  });

  it('shows a followed synonym as a synonym under the accepted name', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier(['Cattleya vetus']));
    renderPage(tileHref('Cattleya vetus'));
    const standing = await screen.findByTestId('dossier-name-standing');
    expect(standing.getAttribute('data-name-standing')).toBe('synonym');
    expect(standing.textContent).toContain(
      'Accepted name: Cattleya labiata. The name you followed, Cattleya vetus, is recorded as a synonym of it.',
    );
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cattleya labiata');
  });

  it('does not guess when the referenced dossier is another taxon: explicit state, next steps, retry', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier([]));
    renderPage(tileHref('Cattleya incerta'));
    const state = await screen.findByTestId('dossier-unavailable');
    expect(state.getAttribute('data-journey-state')).toBe('unavailable');
    expect(state.textContent).toContain('Evidence dossier is not currently available.');
    expect(screen.queryByTestId('dossier-name-standing')).toBeNull();
    expect(screen.queryByTestId('dossier-section')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cattleya incerta');
    expect(screen.getByRole('link', { name: 'Search species' }).getAttribute('href')).toBe('/species');
    const reads = mocks.fetchSpeciesDossier.mock.calls.length;
    mocks.fetchSpeciesDossier.mockResolvedValue(named('Cattleya incerta'));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(mocks.fetchSpeciesDossier.mock.calls.length).toBeGreaterThan(reads));
    expect((await screen.findByTestId('dossier-name-standing')).textContent).toContain(
      'Accepted name: Cattleya incerta.',
    );
  });

  it('keeps an ambiguous name withheld with its candidates and a way out', async () => {
    mocks.fetchSpeciesDossier.mockRejectedValue(new Error('not found'));
    mocks.resolveFederatedSpecies.mockResolvedValue({
      status: 'ambiguous', incoming_name: 'Cattleya labiata', matched_name: null, match_state: 'none', taxon_id: null,
      canonical_dossier_url: null, partner_slug: null, reciprocal_source_url: null, explanation: 'Two taxa.',
      candidates: [
        { taxon_id: '1', accepted_name: 'Cattleya labiata', match_state: 'accepted_name' },
        { taxon_id: '2', accepted_name: 'Cattleya labiata', match_state: 'accepted_name' },
      ],
    });
    renderPage(tileHref('Cattleya labiata'));
    const ambiguous = await screen.findByTestId('dossier-ambiguous');
    expect(ambiguous.querySelectorAll('button')).toHaveLength(2);
    expect(ambiguous.textContent).toContain('What you can do next');
    expect(ambiguous.querySelector('a')?.getAttribute('href')).toBe('/species');
    expect(screen.queryByTestId('dossier-name-standing')).toBeNull();
  });
});

describe('species dossier name standing without a linked name', () => {
  it('shows a public-record synonym as a synonym and keeps its authority off the accepted name', async () => {
    mocks.fetchSpeciesById.mockResolvedValue({
      taxonomy_id: '18346', canonical_name: 'Cattleya vetus', genus: 'Cattleya', species: 'vetus', authority: 'Fixture auth.',
    });
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier(['Cattleya vetus']));
    renderPage('/species/18346');
    const standing = await screen.findByTestId('dossier-name-standing');
    expect(standing.getAttribute('data-name-standing')).toBe('synonym');
    expect(standing.textContent).toContain('The name on the public record for this page, Cattleya vetus, is recorded as a synonym of it.');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cattleya labiata');
    expect(document.body.textContent).not.toContain('Fixture auth.');
  });
});

describe('species dossier name standing with nothing to compare', () => {
  it('still names the accepted name when there is no linked name and no public record', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue({ ...dossier([]), identity: { ...dossier([]).identity, display_name: '' } });
    renderPage('/species/18346');
    const standing = await screen.findByTestId('dossier-name-standing');
    expect(standing.getAttribute('data-name-standing')).toBe('accepted');
    expect(standing.textContent).toContain('Accepted name: Cattleya labiata.');
  });
});
