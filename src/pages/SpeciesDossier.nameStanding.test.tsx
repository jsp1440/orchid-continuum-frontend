// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SpeciesDossierReadError, type SpeciesDossierEnvelope } from '@/lib/speciesDossier';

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

  it.each(['display_name', 'full_scientific_name'] as const)(
    'shows a followed synonym as a synonym even when %s also carries it',
    async (alias) => {
      const envelope = dossier(['Cattleya vetus']);
      mocks.fetchSpeciesDossier.mockResolvedValue({
        ...envelope,
        identity: { ...envelope.identity, [alias]: 'Cattleya vetus' },
      });
      renderPage(tileHref('Cattleya vetus'));
      const standing = await screen.findByTestId('dossier-name-standing');
      expect(standing.getAttribute('data-name-standing')).toBe('synonym');
      expect(standing.textContent).toContain(
        'Accepted name: Cattleya labiata. The name you followed, Cattleya vetus, is recorded as a synonym of it.',
      );
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cattleya labiata');
    },
  );

  it('does not guess when the referenced dossier is another taxon: explicit state, next steps, retry', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier([]));
    renderPage(tileHref('Cattleya incerta'));
    const state = await screen.findByTestId('dossier-identity-unconfirmed');
    expect(state.getAttribute('data-journey-state')).toBe('absent');
    expect(state.textContent).toContain('No evidence dossier is recorded under this exact name.');
    expect(screen.queryByTestId('dossier-unavailable')).toBeNull();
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
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cattleya labiata');
    expect(document.body.textContent).not.toContain('Fixture auth.');
  });
});

describe('species dossier failure states are not collapsed', () => {
  it('names a 401/403 from the dossier service as a permission boundary, not an outage or absence', async () => {
    for (const status of [401, 403]) {
      mocks.fetchSpeciesDossier.mockReset().mockRejectedValue(new SpeciesDossierReadError('refused', 404));
      mocks.resolveFederatedSpecies.mockReset().mockRejectedValue(new SpeciesDossierReadError('refused', status));
      renderPage(tileHref('Cattleya labiata'));
      const state = await screen.findByTestId('dossier-permission-required');
      expect(state.getAttribute('data-journey-state')).toBe('permission_required');
      expect(state.textContent).toContain('Permission required');
      expect(screen.queryByTestId('dossier-unavailable')).toBeNull();
      expect(screen.queryByTestId('dossier-identity-unconfirmed')).toBeNull();
      expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
      cleanup();
    }
  });

  it('names a network or server failure as unavailable, never as "not recorded"', async () => {
    mocks.fetchSpeciesDossier.mockRejectedValue(new TypeError('Failed to fetch'));
    mocks.resolveFederatedSpecies.mockRejectedValue(new SpeciesDossierReadError('down', 503));
    renderPage(tileHref('Cattleya labiata'));
    const state = await screen.findByTestId('dossier-unavailable');
    expect(state.getAttribute('data-journey-state')).toBe('unavailable');
    expect(state.textContent).toContain('Evidence dossier is not currently available.');
    expect(document.body.textContent).not.toContain('Not recorded');
  });

  it('"Try again" re-runs only the dossier resolution, not the public record or fungal reads', async () => {
    mocks.fetchSpeciesDossier.mockRejectedValue(new SpeciesDossierReadError('down', 503));
    mocks.resolveFederatedSpecies.mockRejectedValue(new SpeciesDossierReadError('down', 503));
    renderPage(tileHref('Cattleya labiata'));
    await screen.findByTestId('dossier-unavailable');
    const publicReads = mocks.fetchSpeciesById.mock.calls.length;
    const fungalReads = mocks.fetchMycorrhizal.mock.calls.length;
    const dossierReads = mocks.fetchSpeciesDossier.mock.calls.length;
    expect(publicReads).toBeGreaterThan(0);
    mocks.fetchSpeciesDossier.mockReset().mockResolvedValue(dossier([]));
    mocks.resolveFederatedSpecies.mockReset().mockResolvedValue({
      status: 'resolved', incoming_name: null, matched_name: null, match_state: 'taxon_id', taxon_id: '18346',
      canonical_dossier_url: null, candidates: [], partner_slug: null, reciprocal_source_url: null, explanation: '',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect((await screen.findByTestId('dossier-name-standing')).textContent).toContain('Accepted name: Cattleya labiata.');
    expect(mocks.fetchSpeciesDossier.mock.calls.length).toBeGreaterThan(0);
    expect(dossierReads).toBeGreaterThan(0);
    expect(mocks.fetchSpeciesById).toHaveBeenCalledTimes(publicReads);
    expect(mocks.fetchMycorrhizal).toHaveBeenCalledTimes(fungalReads);
  });
});
