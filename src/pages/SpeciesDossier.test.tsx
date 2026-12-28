// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpeciesDossierEnvelope, DossierSection, EvidenceReceipt } from '@/lib/speciesDossier';

/**
 * Regression coverage for wiring fetchSpeciesDossier's evidence receipts
 * (evidence_state / confidence / license / attribution) into the live
 * /species/:slug page, without breaking the existing ocBackend-backed
 * taxonomy/conservation/mycorrhizal rendering.
 */

const mocks = vi.hoisted(() => ({
  fetchSpeciesById: vi.fn(),
  fetchMycorrhizal: vi.fn(),
  fetchSpeciesDossier: vi.fn(),
  resolveFederatedSpecies: vi.fn(),
  useAuth: vi.fn(() => ({ session: null })),
}));

vi.mock('@/contexts/AuthContext', async () => {
  const actual = await vi.importActual<typeof import('@/contexts/AuthContext')>(
    '@/contexts/AuthContext',
  );
  return {
    ...actual,
    useAuth: mocks.useAuth,
  };
});

vi.mock('@/lib/ocBackend', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ocBackend')>('@/lib/ocBackend');
  return {
    ...actual,
    fetchSpeciesById: mocks.fetchSpeciesById,
    fetchMycorrhizal: mocks.fetchMycorrhizal,
  };
});

// The page hydrates via fetchSpeciesPublicRecord, which falls back to the
// species-search index when the missing /api/species/{id} endpoint 404s.
// Tests delegate it to the fetchSpeciesById mock so both the happy path and
// the null-record paths keep their existing behavior without extra stubs.
vi.mock('@/lib/speciesPublicRecord', () => ({
  fetchSpeciesPublicRecord: (taxonomyId: string, _hintName: string | null, signal?: AbortSignal) =>
    mocks.fetchSpeciesById(taxonomyId, signal),
}));

vi.mock('@/lib/speciesDossier', async () => {
  const actual = await vi.importActual<typeof import('@/lib/speciesDossier')>('@/lib/speciesDossier');
  return {
    ...actual,
    fetchSpeciesDossier: mocks.fetchSpeciesDossier,
    resolveFederatedSpecies: mocks.resolveFederatedSpecies,
  };
});

const { default: SpeciesDossier } = await import('@/pages/SpeciesDossier');

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function emptySection(overrides: Partial<DossierSection> = {}): DossierSection {
  return {
    state: 'unavailable',
    summary: null,
    items: [],
    receipts: [],
    unavailable_reason: null,
    ...overrides,
  };
}

function receipt(overrides: Partial<EvidenceReceipt> = {}): EvidenceReceipt {
  return {
    source_id: 'src-1',
    source_name: 'GBIF Occurrence Index',
    source_url: 'https://gbif.org/record/1',
    record_id: 'rec-1',
    retrieved_at: '2026-08-01T00:00:00Z',
    license: 'CC-BY 4.0',
    attribution: 'Global Biodiversity Information Facility',
    evidence_state: 'available',
    confidence: 0.87,
    notes: null,
    ...overrides,
  };
}

function dossier(overrides: Partial<SpeciesDossierEnvelope> = {}): SpeciesDossierEnvelope {
  const base: SpeciesDossierEnvelope = {
    contract_version: 'oc-species-dossier-v1',
    generated_at: '2026-08-01T00:00:00Z',
    identity: {
      taxon_id: 'cattleya-labiata',
      display_name: 'Cattleya labiata',
      full_scientific_name: 'Cattleya labiata Lindl.',
      accepted_name: 'Cattleya labiata',
      authorship: 'Lindl.',
      rank: 'species',
      genus: 'Cattleya',
      specific_epithet: 'labiata',
      taxonomic_status: 'accepted',
      synonyms: [],
    },
    nomenclature: emptySection(),
    protologue: emptySection(),
    type_material: emptySection(),
    historical_media: emptySection(),
    living_media: emptySection(),
    morphology: emptySection(),
    distribution: emptySection(),
    ecology: emptySection(),
    phenology: emptySection(),
    pollinators: emptySection(),
    mycorrhizae: emptySection(),
    conservation: emptySection(),
    literature: emptySection(),
    cultivation: emptySection(),
    knowledge_graph: emptySection(),
    calyx_narrative: emptySection(),
    research_gaps: emptySection(),
    atlas: {
      contract_version: 'oc-species-atlas-v1',
      taxon_id: 'cattleya-labiata',
      generated_at: '2026-08-01T00:00:00Z',
      layers: [],
      unavailable_layers: [],
      provenance: [],
    },
    related_species: [],
    matrix_url: '',
    partner_references: [],
    provenance: [],
  };
  return { ...base, ...overrides };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.fetchSpeciesById.mockReset().mockResolvedValue({
    taxonomy_id: 'cattleya-labiata',
    canonical_name: 'Cattleya labiata',
    genus: 'Cattleya',
    species: 'labiata',
    family: 'Orchidaceae',
  });
  mocks.fetchMycorrhizal.mockReset().mockResolvedValue({ status: 404, partners: [] });
  mocks.fetchSpeciesDossier.mockReset();
  mocks.resolveFederatedSpecies.mockReset().mockResolvedValue({
    status: 'unresolved',
    incoming_name: null,
    matched_name: null,
    match_state: 'none',
    taxon_id: null,
    canonical_dossier_url: null,
    candidates: [],
    partner_slug: null,
    reciprocal_source_url: null,
    explanation: 'No federated match.',
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function renderPage(path = '/species/cattleya-labiata') {
  act(() => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/species/:slug" element={<SpeciesDossier />} />
        </Routes>
      </MemoryRouter>,
    );
  });
}

describe('evidence receipt rendering', () => {
  it('renders evidence_state, confidence, license, and attribution for a section the backend covered', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(
      dossier({
        distribution: emptySection({
          state: 'available',
          summary: 'Recorded across the Brazilian Atlantic Forest.',
          receipts: [
            receipt({
              source_name: 'GBIF Occurrence Index',
              confidence: 0.87,
              license: 'CC-BY 4.0',
              attribution: 'Global Biodiversity Information Facility',
              evidence_state: 'available',
            }),
          ],
        }),
      }),
    );

    renderPage();
    await flush();

    const section = Array.from(container.querySelectorAll('[data-testid="dossier-section"]')).find(
      (el) => el.getAttribute('data-section-label') === 'Distribution',
    );
    expect(section).toBeTruthy();
    expect(section?.textContent).toContain('Recorded across the Brazilian Atlantic Forest.');
    expect(section?.querySelector('[data-testid="evidence-state"]')?.textContent).toBe('Available');
    expect(section?.querySelector('[data-testid="evidence-confidence"]')?.textContent).toContain(
      '0.87',
    );
    expect(section?.querySelector('[data-testid="evidence-license"]')?.textContent).toContain(
      'CC-BY 4.0',
    );
    expect(section?.querySelector('[data-testid="evidence-attribution"]')?.textContent).toContain(
      'Global Biodiversity Information Facility',
    );
    expect(section?.querySelector('a[href="https://gbif.org/record/1"]')).toBeTruthy();
  });

  it('renders one card per receipt when a section carries multiple sources', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(
      dossier({
        literature: emptySection({
          state: 'available',
          summary: 'Multiple primary descriptions on file.',
          receipts: [
            receipt({ source_id: 'a', source_name: 'Source A' }),
            receipt({ source_id: 'b', source_name: 'Source B', confidence: 0.4 }),
          ],
        }),
      }),
    );

    renderPage();
    await flush();

    const section = Array.from(container.querySelectorAll('[data-testid="dossier-section"]')).find(
      (el) => el.getAttribute('data-section-label') === 'Literature',
    );
    expect(section?.querySelectorAll('[data-testid="evidence-receipt"]')).toHaveLength(2);
  });
});

describe('honest fallback when evidence is missing', () => {
  it('shows an unavailable state and reason instead of fabricating evidence', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(
      dossier({
        cultivation: emptySection({
          state: 'unavailable',
          unavailable_reason: 'No cultivation records have been linked yet.',
        }),
      }),
    );

    renderPage();
    await flush();

    const section = Array.from(container.querySelectorAll('[data-testid="dossier-section"]')).find(
      (el) => el.getAttribute('data-section-label') === 'Cultivation',
    );
    expect(section?.querySelector('[data-testid="evidence-state"]')?.textContent).toBe('Unavailable');
    expect(section?.textContent).toContain('No cultivation records have been linked yet.');
    expect(section?.querySelectorAll('[data-testid="evidence-receipt"]')).toHaveLength(0);
  });

  it('reports confidence as not supplied rather than inventing a number', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(
      dossier({
        ecology: emptySection({
          state: 'provisional',
          summary: 'Habitat notes exist but are unverified.',
          receipts: [receipt({ confidence: null })],
        }),
      }),
    );

    renderPage();
    await flush();

    const section = Array.from(container.querySelectorAll('[data-testid="dossier-section"]')).find(
      (el) => el.getAttribute('data-section-label') === 'Ecology',
    );
    const confidenceText = section?.querySelector('[data-testid="evidence-confidence"]')?.textContent ?? '';
    expect(confidenceText).toContain('not supplied');
    expect(confidenceText).not.toMatch(/\d\.\d\d/);
  });

  it('treats a zero confidence as a real reported value, not as absent', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(
      dossier({
        phenology: emptySection({
          state: 'modeled',
          receipts: [receipt({ confidence: 0 })],
        }),
      }),
    );

    renderPage();
    await flush();

    const section = Array.from(container.querySelectorAll('[data-testid="dossier-section"]')).find(
      (el) => el.getAttribute('data-section-label') === 'Phenology',
    );
    const confidenceText = section?.querySelector('[data-testid="evidence-confidence"]')?.textContent ?? '';
    expect(confidenceText).toContain('0.00');
    expect(confidenceText).not.toContain('not supplied');
  });

  it('shows license as not stated rather than inventing one', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(
      dossier({
        morphology: emptySection({
          state: 'provisional',
          receipts: [receipt({ license: null })],
        }),
      }),
    );

    renderPage();
    await flush();

    const section = Array.from(container.querySelectorAll('[data-testid="dossier-section"]')).find(
      (el) => el.getAttribute('data-section-label') === 'Morphology',
    );
    expect(section?.querySelector('[data-testid="evidence-license"]')?.textContent).toContain(
      'not stated',
    );
  });

  it('does not render an attribution line when the backend omitted one', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(
      dossier({
        morphology: emptySection({
          state: 'provisional',
          receipts: [receipt({ attribution: null })],
        }),
      }),
    );

    renderPage();
    await flush();

    const section = Array.from(container.querySelectorAll('[data-testid="dossier-section"]')).find(
      (el) => el.getAttribute('data-section-label') === 'Morphology',
    );
    expect(section?.querySelector('[data-testid="evidence-attribution"]')).toBeNull();
  });

  it('shows an honest page-level fallback when the dossier endpoint fails, without breaking the rest of the page', async () => {
    mocks.fetchSpeciesDossier.mockRejectedValue(new Error('503'));

    renderPage();
    await flush();

    expect(container.textContent).toContain('Evidence dossier is not currently available.');
    // The rest of the page must still render from the existing ocBackend contract.
    expect(container.textContent).toContain('Cattleya labiata');
    expect(container.querySelectorAll('[data-testid="dossier-section"]')).toHaveLength(0);
  });
});

describe('conservation and distribution evidence merged into their existing blocks', () => {
  it('renders dossier conservation evidence inside the Conservation status block, not a duplicate generic section', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(
      dossier({
        conservation: emptySection({
          state: 'available',
          summary: 'Assessed as Endangered under IUCN criteria B1ab.',
          receipts: [
            receipt({
              source_name: 'IUCN Red List',
              confidence: 0.9,
              license: 'CC-BY-NC 4.0',
            }),
          ],
        }),
      }),
    );

    renderPage();
    await flush();

    const sections = Array.from(
      container.querySelectorAll('[data-testid="dossier-section"]'),
    ).filter((el) => el.getAttribute('data-section-label') === 'Conservation evidence');
    expect(sections).toHaveLength(1);
    expect(sections[0].textContent).toContain('Assessed as Endangered under IUCN criteria B1ab.');
    expect(sections[0].querySelector('[data-testid="evidence-license"]')?.textContent).toContain(
      'CC-BY-NC 4.0',
    );
  });

  it('renders dossier distribution evidence inside the Native range & habitat block, not a duplicate generic section', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(
      dossier({
        distribution: emptySection({
          state: 'available',
          summary: 'Recorded across the Brazilian Atlantic Forest.',
          receipts: [receipt({ source_name: 'GBIF Occurrence Index' })],
        }),
      }),
    );

    renderPage();
    await flush();

    const sections = Array.from(
      container.querySelectorAll('[data-testid="dossier-section"]'),
    ).filter((el) => el.getAttribute('data-section-label') === 'Distribution');
    expect(sections).toHaveLength(1);
    expect(sections[0].textContent).toContain('Recorded across the Brazilian Atlantic Forest.');
  });

  it('does not render conservation/distribution evidence blocks when the dossier fetch failed, without breaking the ocBackend fallback', async () => {
    mocks.fetchSpeciesDossier.mockRejectedValue(new Error('503'));

    renderPage();
    await flush();

    expect(
      container.querySelectorAll('[data-testid="dossier-section"]'),
    ).toHaveLength(0);
    expect(container.textContent).toContain('Not yet assessed in the Continuum record.');
  });
});

describe('no regression to existing SpeciesDossier behavior', () => {
  it('still renders taxonomy fields from fetchSpeciesById', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier());
    renderPage();
    await flush();
    expect(container.textContent).toContain('Orchidaceae');
    expect(container.textContent).toContain('Cattleya');
  });

  it('still degrades mycorrhizal partners to "Data coming soon" on a 404, unaffected by the dossier mycorrhizae section', async () => {
    mocks.fetchMycorrhizal.mockResolvedValue({ status: 404, partners: [] });
    mocks.fetchSpeciesDossier.mockResolvedValue(
      dossier({ mycorrhizae: emptySection({ state: 'available', summary: 'ignored' }) }),
    );

    renderPage();
    await flush();

    expect(container.textContent).toContain('Data coming soon');
    expect(container.textContent).toContain('no record yet');
    // The legacy mycorrhizal block must still be driven by fetchMycorrhizal, not the dossier section.
    expect(
      Array.from(container.querySelectorAll('[data-testid="dossier-section"]')).some(
        (el) => el.getAttribute('data-section-label') === 'Mycorrhizae',
      ),
    ).toBe(false);
  });

  it('still renders real mycorrhizal partners when fetchMycorrhizal returns records', async () => {
    mocks.fetchMycorrhizal.mockResolvedValue({
      status: 200,
      partners: [{ fungal_taxon: 'Rhizoctonia sp.', family: 'Ceratobasidiaceae', type: 'orchid mycorrhiza' }],
    });
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier());

    renderPage();
    await flush();

    expect(container.textContent).toContain('Rhizoctonia sp.');
  });

  it('still shows the conservation status fallback when ocBackend has no assessment', async () => {
    mocks.fetchSpeciesById.mockResolvedValue({
      taxonomy_id: 'cattleya-labiata',
      canonical_name: 'Cattleya labiata',
    });
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier());

    renderPage();
    await flush();

    expect(container.textContent).toContain('Not yet assessed in the Continuum record.');
  });
});

describe('federated source attribution', () => {
  it('renders only backend-supplied partner attribution for a resolved match', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(
      dossier({
        partner_references: [{
          partner_id: 'orchid-partner',
          partner_name: 'Orchid Partner Catalogue',
          source_url: 'https://partner.example/species/cattleya-labiata',
          attribution_text: 'Record supplied by Orchid Partner Catalogue.',
          permissions: {
            linking: true,
            indexing: true,
            quotation: true,
            images: false,
            trait_extraction: false,
            api_access: true,
          },
          match_state: 'accepted_name',
          last_verified_at: '2026-09-01T00:00:00Z',
        }],
      }),
    );
    mocks.resolveFederatedSpecies.mockResolvedValue({
      status: 'resolved',
      incoming_name: 'Cattleya labiata',
      matched_name: 'Cattleya labiata',
      match_state: 'accepted_name',
      taxon_id: 'cattleya-labiata',
      canonical_dossier_url: '/species/cattleya-labiata',
      candidates: [],
      partner_slug: 'orchid-partner',
      reciprocal_source_url: 'https://partner.example/species/cattleya-labiata',
      explanation: 'Resolved from partner identity.',
    });

    renderPage();
    await flush();

    const attribution = container.querySelector('[data-testid="federated-attribution"]');
    expect(attribution?.textContent).toContain('Orchid Partner Catalogue');
    expect(attribution?.textContent).toContain('Record supplied by Orchid Partner Catalogue.');
    expect(
      attribution?.querySelector('a[href="https://partner.example/species/cattleya-labiata"]'),
    ).toBeTruthy();
  });

  it('renders an honest not-federated state for an empty resolution', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier());
    renderPage();
    await flush();

    expect(container.textContent).toContain('Not federated for this species.');
    expect(container.querySelector('[data-testid="federated-attribution"]')).toBeNull();
  });

  it('renders source unavailable when federation resolution fails without inventing attribution', async () => {
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier());
    mocks.resolveFederatedSpecies.mockRejectedValue(new Error('503'));

    renderPage();
    await flush();

    expect(container.textContent).toContain('Federated source unavailable.');
    expect(container.textContent).not.toContain('Orchid Partner Catalogue');
    expect(container.querySelector('[data-testid="federated-attribution"]')).toBeNull();
  });
});

describe('Species Dossier → Atlas mounted continuity', () => {
  function atlasLink(): HTMLAnchorElement | null {
    return container.querySelector<HTMLAnchorElement>('a[href^="/atlas?species="]');
  }

  it('routes the View on Atlas action through the canonical identity resolver, not a hand-built query', async () => {
    mocks.fetchSpeciesById.mockResolvedValue({
      taxonomy_id: 'cattleya-labiata',
      canonical_name: 'Cattleya labiata',
    });
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier());

    renderPage();
    await flush();

    const link = atlasLink();
    expect(link).toBeTruthy();
    // Exactly the bounded canonical binomial, URL-encoded, and nothing else.
    expect(link?.getAttribute('href')).toBe('/atlas?species=Cattleya+labiata');
    expect(link?.textContent).toContain('View on Atlas');
  });

  it('never adopts a dossier for another species: a name mismatch re-resolves the subject', async () => {
    // The route id names a different taxon in the Calyx id space than in the
    // ocBackend one. The labiata dossier must not be shown on a percivaliana page.
    mocks.fetchSpeciesById.mockResolvedValue({
      taxonomy_id: 'cattleya-labiata',
      canonical_name: 'Cattleya percivaliana',
    });
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier());

    renderPage();
    await flush();

    expect(mocks.resolveFederatedSpecies).toHaveBeenCalledWith(
      { name: 'Cattleya percivaliana' },
      expect.anything(),
    );
    expect(container.textContent).toContain('No evidence dossier is recorded under this exact name.');
    expect(atlasLink()?.getAttribute('href')).toBe('/atlas?species=Cattleya+percivaliana');
  });
  it('fails closed: hides the Atlas action when only an opaque route id is available', async () => {
    // No canonical_name / scientific_name from ocBackend, and the dossier fetch
    // fails, so the only thing identifying the record is the opaque route slug.
    mocks.fetchSpeciesById.mockResolvedValue({
      taxonomy_id: 'cattleya-labiata',
    });
    mocks.fetchSpeciesDossier.mockRejectedValue(new Error('503'));

    renderPage();
    await flush();

    // The rest of the page still renders, but the Atlas action must be absent
    // rather than leaking the route id into an Atlas search.
    expect(atlasLink()).toBeNull();
    expect(container.querySelector('a[href^="/atlas"]')).toBeNull();
  });

  it('fails closed when the authoritative identity field is malformed instead of widening it', async () => {
    mocks.fetchSpeciesById.mockResolvedValue({
      taxonomy_id: 'cattleya-labiata',
      canonical_name: 'Cattleya labiata',
    });
    // Accepted name is supplied first but malformed (an opaque route fragment);
    // the resolver must fail closed rather than skip down to the clean canonical.
    mocks.fetchSpeciesDossier.mockResolvedValue(
      dossier({
        identity: {
          ...dossier().identity,
          accepted_name: '/species/opaque-route-id',
          full_scientific_name: '/species/opaque-route-id',
        },
      }),
    );

    renderPage();
    await flush();

    expect(atlasLink()).toBeNull();
  });
});

describe('dossier subject identity across id spaces', () => {
  const caladenia = () =>
    dossier({
      identity: {
        ...dossier().identity,
        taxon_id: '6056',
        display_name: 'Caladenia x suffusa',
        full_scientific_name: 'Caladenia x suffusa Hopper & A. P. Br.',
        accepted_name: 'Caladenia x suffusa',
        genus: 'Caladenia',
        specific_epithet: 'x',
      },
      knowledge_graph: emptySection({ state: 'available', summary: 'Caladenia relations.' }),
    });
  const labiata = (id = '7904') =>
    dossier({
      identity: { ...dossier().identity, taxon_id: id },
      knowledge_graph: emptySection({ state: 'available', summary: 'Labiata relations.' }),
    });

  it('uses a photo candidate only for the named dossier, keeping its ID out of public record lookups', async () => {
    const name = 'Cattleya labiata Lindl.';
    mocks.fetchSpeciesById.mockResolvedValue({
      taxonomy_id: '6056', canonical_name: 'Cattleya labiata', scientific_name: name,
    });
    mocks.fetchSpeciesDossier.mockResolvedValue(labiata());
    renderPage(`/species/${encodeURIComponent(name)}?name=${encodeURIComponent(name)}&dossierCandidate=7904`);
    await flush();
    expect(mocks.fetchSpeciesById).toHaveBeenCalledWith(name, expect.anything());
    expect(mocks.fetchSpeciesDossier).toHaveBeenCalledWith('7904', expect.anything());
    expect(container.textContent).toContain('Labiata relations.');
  });

  it('withholds the evidence when a photo candidate refers to a different species', async () => {
    mocks.fetchSpeciesById.mockResolvedValue(null);
    mocks.fetchSpeciesDossier.mockResolvedValue(caladenia());
    renderPage('/species/Cattleya%20labiata?name=Cattleya%20labiata&dossierCandidate=6056');
    await flush();
    expect(mocks.resolveFederatedSpecies).toHaveBeenCalledWith({ name: 'Cattleya labiata' }, expect.anything());
    expect(container.textContent).not.toContain('Caladenia relations.');
  });

  it('shows the dossier of the linked species, not of the colliding route id', async () => {
    // Production: public search "Cattleya labiata" is 6056 and links here with
    // its name; Calyx 6056 is Caladenia x suffusa; public detail 404s.
    mocks.fetchSpeciesById.mockResolvedValue(null);
    mocks.fetchSpeciesDossier.mockImplementation(async (id: string) =>
      id === '6056' ? caladenia() : labiata(),
    );
    mocks.resolveFederatedSpecies.mockImplementation(async (params: { name?: string }) => ({
      status: params.name ? 'resolved' : 'unresolved',
      incoming_name: params.name ?? null,
      matched_name: params.name ? 'Cattleya labiata' : null,
      match_state: params.name ? 'accepted_name' : 'none',
      taxon_id: params.name ? '7904' : null,
      canonical_dossier_url: null,
      candidates: [],
      partner_slug: null,
      reciprocal_source_url: null,
      explanation: '',
    }));

    renderPage('/species/6056?name=Cattleya%20labiata');
    await flush();
    await flush();

    expect(mocks.fetchSpeciesDossier).toHaveBeenCalledWith('7904', expect.anything());
    expect(container.textContent).toContain('Labiata relations.');
    expect(container.textContent).not.toContain('Caladenia');
    expect(container.querySelector('h1')?.textContent).toBe('Cattleya labiata');
  });

  it('keeps the route dossier when it is the linked species', async () => {
    mocks.fetchSpeciesById.mockResolvedValue(null);
    mocks.fetchSpeciesDossier.mockResolvedValue(labiata());

    renderPage('/species/7904?name=Cattleya%20labiata');
    await flush();

    expect(mocks.fetchSpeciesDossier).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Labiata relations.');
    expect(mocks.resolveFederatedSpecies).toHaveBeenCalledWith(
      { taxonId: '7904' },
      expect.anything(),
    );
  });

  it('withholds the dossier and lists the candidates when the name is ambiguous', async () => {
    mocks.fetchSpeciesById.mockResolvedValue(null);
    mocks.fetchSpeciesDossier.mockResolvedValue(caladenia());
    mocks.resolveFederatedSpecies.mockResolvedValue({
      status: 'ambiguous',
      incoming_name: 'Cattleya labiata',
      matched_name: null,
      match_state: 'none',
      taxon_id: null,
      canonical_dossier_url: null,
      candidates: [
        { taxon_id: '7904', accepted_name: 'Cattleya labiata', match_state: 'accepted_name' },
        { taxon_id: '34325', accepted_name: 'Cattleya labiata', match_state: 'accepted_name' },
      ],
      partner_slug: null,
      reciprocal_source_url: null,
      explanation: 'Multiple canonical taxa match the supplied identifier; human selection is required.',
    });

    renderPage('/species/6056?name=Cattleya%20labiata');
    await flush();
    await flush();

    const ambiguous = container.querySelector('[data-testid="dossier-ambiguous"]');
    expect(ambiguous?.textContent).toContain('More than one canonical taxon is named Cattleya labiata');
    expect(ambiguous?.textContent).toContain('canonical taxon 7904');
    expect(ambiguous?.textContent).toContain('canonical taxon 34325');
    expect(container.textContent).not.toContain('Caladenia');
    expect(container.querySelectorAll('[data-testid="dossier-section"]')).toHaveLength(0);
  });

  it('lets a person resolve an ambiguous dossier by choosing a candidate', async () => {
    mocks.fetchSpeciesById.mockResolvedValue(null);
    // The route id keys a different species; the second candidate's dossier is
    // the named subject — the same governed contract as the initial resolve.
    mocks.fetchSpeciesDossier.mockImplementation(async (id: string) =>
      id === '6056' ? caladenia() : labiata(id),
    );
    mocks.resolveFederatedSpecies.mockImplementation(async (params: { name?: string }) =>
      params.name
        ? {
            status: 'ambiguous',
            incoming_name: 'Cattleya labiata',
            matched_name: null,
            match_state: 'none',
            taxon_id: null,
            canonical_dossier_url: null,
            candidates: [
              { taxon_id: '7904', accepted_name: 'Cattleya labiata', match_state: 'accepted_name' },
              { taxon_id: '34325', accepted_name: 'Cattleya labiata', match_state: 'accepted_name' },
            ],
            partner_slug: null,
            reciprocal_source_url: null,
            explanation: 'Multiple canonical taxa match the supplied identifier; human selection is required.',
          }
        : {
            status: 'resolved',
            incoming_name: null,
            matched_name: 'Cattleya labiata',
            match_state: 'accepted_name',
            taxon_id: '34325',
            canonical_dossier_url: null,
            candidates: [],
            partner_slug: null,
            reciprocal_source_url: null,
            explanation: '',
          },
    );

    renderPage('/species/6056?name=Cattleya%20labiata');
    await flush();
    await flush();

    const ambiguous = container.querySelector('[data-testid="dossier-ambiguous"]');
    const buttons = ambiguous?.querySelectorAll('button') ?? [];
    expect(buttons).toHaveLength(2);

    act(() => {
      buttons[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await flush();
    await flush();
    await flush();

    // The chosen candidate's canonical taxon id drives a fresh governed resolve.
    expect(mocks.fetchSpeciesDossier.mock.calls.map((call) => call[0])).toContain('34325');
    expect(container.querySelector('[data-testid="dossier-ambiguous"]')).toBeNull();
    expect(container.textContent).toContain('Labiata relations.');
    expect(container.textContent).not.toContain('Caladenia');
  });

  it('withholds the original route image, conservation, range and fungal partners after choosing a canonical candidate', async () => {
    mocks.fetchSpeciesById.mockResolvedValue({
      taxonomy_id: '6056',
      canonical_name: 'Cattleya labiata',
      hero_image_url: 'https://example.org/route-6056.jpg',
      conservation_status: 'Endangered',
      region: 'Original route range only',
    });
    mocks.fetchMycorrhizal.mockResolvedValue({
      status: 200,
      partners: [{ fungal_taxon: 'Wrong route fungus' }],
    });
    mocks.fetchSpeciesDossier.mockImplementation(async (id: string) =>
      id === '6056' ? caladenia() : labiata(id),
    );
    mocks.resolveFederatedSpecies.mockResolvedValue({
      status: 'ambiguous',
      incoming_name: 'Cattleya labiata',
      matched_name: null,
      match_state: 'none',
      taxon_id: null,
      canonical_dossier_url: null,
      candidates: [
        { taxon_id: '7904', accepted_name: 'Cattleya labiata', match_state: 'accepted_name' },
        { taxon_id: '34325', accepted_name: 'Cattleya labiata', match_state: 'accepted_name' },
      ],
      partner_slug: null,
      reciprocal_source_url: null,
      explanation: 'Human selection required.',
    });

    renderPage('/species/6056?name=Cattleya%20labiata');
    await flush();
    await flush();

    expect(container.querySelector('img[src="https://example.org/route-6056.jpg"]')).not.toBeNull();
    expect(container.textContent).toContain('Wrong route fungus');

    const candidates = container.querySelectorAll('[data-testid="dossier-ambiguous"] button');
    expect(candidates).toHaveLength(2);
    act(() => {
      candidates[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await flush();
    await flush();

    expect(container.textContent).toContain('Labiata relations.');
    expect(container.querySelector('[data-testid="candidate-public-fields-withheld"]')?.textContent)
      .toContain('canonical taxon 34325');
    expect(container.querySelector('img[src="https://example.org/route-6056.jpg"]')).toBeNull();
    expect(container.textContent).not.toContain('Endangered');
    expect(container.textContent).not.toContain('Original route range only');
    expect(container.textContent).not.toContain('Wrong route fungus');
  });

  it('ignores a late candidate response after navigation to a different species', async () => {
    let finishCandidate!: (value: SpeciesDossierEnvelope) => void;
    const pendingCandidate = new Promise<SpeciesDossierEnvelope>((resolve) => {
      finishCandidate = resolve;
    });
    mocks.fetchSpeciesById.mockImplementation(async (id: string) =>
      id === 'new-id'
        ? { taxonomy_id: 'new-id', canonical_name: 'Dracula simia' }
        : null,
    );
    mocks.fetchSpeciesDossier.mockImplementation((id: string) => {
      if (id === '6056') return Promise.resolve(caladenia());
      if (id === '34325') return pendingCandidate;
      return Promise.reject(new Error('No dossier fixture for the new species'));
    });
    mocks.resolveFederatedSpecies.mockResolvedValue({
      status: 'ambiguous',
      incoming_name: 'Cattleya labiata',
      matched_name: null,
      match_state: 'none',
      taxon_id: null,
      canonical_dossier_url: null,
      candidates: [
        { taxon_id: '34325', accepted_name: 'Cattleya labiata', match_state: 'accepted_name' },
      ],
      partner_slug: null,
      reciprocal_source_url: null,
      explanation: 'Human selection required.',
    });
    const Navigate = () => {
      const navigate = useNavigate();
      return (
        <button data-testid="navigate-next" onClick={() => navigate('/species/new-id?name=Dracula%20simia')}>
          Next species
        </button>
      );
    };
    act(() => root.render(
      <MemoryRouter initialEntries={['/species/6056?name=Cattleya%20labiata']}>
        <Navigate />
        <Routes><Route path="/species/:slug" element={<SpeciesDossier />} /></Routes>
      </MemoryRouter>,
    ));
    await flush();
    await flush();

    const choose = container.querySelector<HTMLButtonElement>('[data-testid="dossier-ambiguous"] button');
    expect(choose).not.toBeNull();
    act(() => choose?.click());
    await flush();
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="navigate-next"]')?.click());
    await flush();
    expect(container.querySelector('h1')?.textContent).toBe('Dracula simia');

    await act(async () => finishCandidate(labiata()));
    await flush();
    expect(container.querySelector('h1')?.textContent).toBe('Dracula simia');
    expect(container.textContent).not.toContain('Labiata relations.');
    expect(container.querySelector('[data-testid="candidate-public-fields-withheld"]')).toBeNull();
  });

  it('does not let old public image or fungal responses replace a new species after navigation', async () => {
    let finishOldPublic!: (value: {
      taxonomy_id: string;
      canonical_name: string;
      hero_image_url: string;
    }) => void;
    let finishOldMyco!: (value: {
      status: number;
      partners: Array<{ fungal_taxon: string }>;
    }) => void;
    const oldPublic = new Promise<{
      taxonomy_id: string;
      canonical_name: string;
      hero_image_url: string;
    }>((resolve) => { finishOldPublic = resolve; });
    const oldMyco = new Promise<{
      status: number;
      partners: Array<{ fungal_taxon: string }>;
    }>((resolve) => { finishOldMyco = resolve; });

    mocks.fetchSpeciesById.mockImplementation((id: string) =>
      id === 'old-id'
        ? oldPublic
        : Promise.resolve({
            taxonomy_id: 'new-id',
            canonical_name: 'Dracula simia',
            hero_image_url: 'https://example.org/new-route.jpg',
          }),
    );
    mocks.fetchMycorrhizal.mockImplementation((id: string) =>
      id === 'old-id'
        ? oldMyco
        : Promise.resolve({
            status: 200,
            partners: [{ fungal_taxon: 'New route fungus' }],
          }),
    );
    mocks.fetchSpeciesDossier.mockRejectedValue(new Error('No dossier fixture'));
    const Navigate = () => {
      const navigate = useNavigate();
      return <button data-testid="navigate-next" onClick={() => navigate('/species/new-id?name=Dracula%20simia')}>Next species</button>;
    };
    act(() => root.render(
      <MemoryRouter initialEntries={['/species/old-id']}>
        <Navigate />
        <Routes><Route path="/species/:slug" element={<SpeciesDossier />} /></Routes>
      </MemoryRouter>,
    ));
    await flush();
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="navigate-next"]')?.click());
    await flush();
    await flush();
    expect(container.querySelector('h1')?.textContent).toBe('Dracula simia');
    expect(container.textContent).toContain('New route fungus');
    const dossierCallsBeforeLateResponse = mocks.fetchSpeciesDossier.mock.calls.length;

    await act(async () => {
      finishOldPublic({
        taxonomy_id: 'old-id',
        canonical_name: 'Cattleya labiata',
        hero_image_url: 'https://example.org/stale-route.jpg',
      });
      finishOldMyco({
        status: 200,
        partners: [{ fungal_taxon: 'Wrong old-route fungus' }],
      });
    });
    await flush();
    expect(container.querySelector('h1')?.textContent).toBe('Dracula simia');
    expect(container.textContent).toContain('New route fungus');
    expect(container.textContent).not.toContain('Wrong old-route fungus');
    expect(container.querySelector('img[src="https://example.org/stale-route.jpg"]')).toBeNull();
    expect(mocks.fetchSpeciesDossier).toHaveBeenCalledTimes(dossierCallsBeforeLateResponse);
  });

  it('ignores a delayed federated attribution from the previous species route', async () => {
    let finishOldFederation!: (value: Awaited<ReturnType<typeof import('@/lib/speciesDossier').resolveFederatedSpecies>>) => void;
    const oldFederation = new Promise<
      Awaited<ReturnType<typeof import('@/lib/speciesDossier').resolveFederatedSpecies>>
    >((resolve) => { finishOldFederation = resolve; });
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier());
    mocks.resolveFederatedSpecies.mockReturnValueOnce(oldFederation);
    const Navigate = () => {
      const navigate = useNavigate();
      return <button data-testid="navigate-next" onClick={() => navigate('/species/new-id?name=Dracula%20simia')}>Next species</button>;
    };
    act(() => root.render(
      <MemoryRouter initialEntries={['/species/cattleya-labiata']}>
        <Navigate />
        <Routes><Route path="/species/:slug" element={<SpeciesDossier />} /></Routes>
      </MemoryRouter>,
    ));
    await flush();
    await flush();
    expect(mocks.resolveFederatedSpecies).toHaveBeenCalledTimes(1);

    mocks.fetchSpeciesById.mockResolvedValue({
      taxonomy_id: 'new-id',
      canonical_name: 'Dracula simia',
    });
    mocks.fetchSpeciesDossier.mockRejectedValue(new Error('No dossier fixture'));
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="navigate-next"]')?.click());
    await flush();
    await flush();
    expect(container.querySelector('h1')?.textContent).toBe('Dracula simia');

    await act(async () => finishOldFederation({
      status: 'resolved',
      incoming_name: null,
      matched_name: 'Cattleya labiata',
      match_state: 'accepted_name',
      taxon_id: 'cattleya-labiata',
      canonical_dossier_url: null,
      candidates: [],
      partner_slug: 'old-partner',
      reciprocal_source_url: 'https://example.org/stale-evidence',
      explanation: 'Stale previous-species attribution',
    }));
    await flush();
    expect(container.querySelector('h1')?.textContent).toBe('Dracula simia');
    expect(container.textContent).not.toContain('Stale previous-species attribution');
    expect(container.querySelector('a[href="https://example.org/stale-evidence"]')).toBeNull();
  });

  it('never shows the species dossier for an infraspecific subject the resolver normalised (checker probe)', async () => {
    mocks.fetchSpeciesById.mockResolvedValue(null);
    mocks.fetchSpeciesDossier.mockImplementation(async (id: string) =>
      id === '6056' ? caladenia() : labiata(),
    );
    mocks.resolveFederatedSpecies.mockImplementation(async (params: { name?: string }) => ({
      status: params.name ? 'resolved' : 'unresolved',
      incoming_name: params.name ?? null,
      matched_name: params.name ? 'Cattleya labiata' : null,
      match_state: params.name ? 'accepted_name' : 'none',
      taxon_id: params.name ? '7904' : null,
      canonical_dossier_url: null,
      candidates: [],
      partner_slug: null,
      reciprocal_source_url: null,
      explanation: '',
    }));

    renderPage('/species/6056?name=Cattleya%20labiata%20fo.%20alba');
    await flush();
    await flush();

    expect(container.textContent).toContain('No evidence dossier is recorded under this exact name.');
    expect(container.textContent).not.toContain('Labiata relations.');
    expect(container.textContent).not.toContain('Caladenia');
    expect(container.querySelectorAll('[data-testid="dossier-section"]')).toHaveLength(0);
    expect(container.querySelector('h1')?.textContent).toBe('Cattleya labiata fo. alba');
  });

  it('fails closed when the link names a different species than the public record under the id', async () => {
    mocks.fetchSpeciesById.mockResolvedValue({
      taxonomy_id: '6056',
      canonical_name: 'Cattleya percivaliana',
      family: 'Orchidaceae',
      conservation_status: 'Endangered',
    });
    mocks.fetchSpeciesDossier.mockResolvedValue(labiata());

    renderPage('/species/6056?name=Cattleya%20labiata');
    await flush();
    await flush();

    const conflict = container.querySelector('[data-testid="dossier-subject-conflict"]');
    expect(conflict?.textContent).toContain('This link names Cattleya labiata');
    expect(conflict?.textContent).toContain('Cattleya percivaliana');
    expect(mocks.fetchSpeciesDossier).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain('Labiata relations.');
    expect(container.textContent).not.toContain('Endangered');
    expect(container.querySelector('h1')?.textContent).toBe('Cattleya labiata');
    expect(container.querySelector('a[href^="/atlas"]')).toBeNull();
  });
});

describe('why the evidence dossier is not shown', () => {
  const actualDossierClient = vi.importActual<typeof import('@/lib/speciesDossier')>(
    '@/lib/speciesDossier',
  );

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function reasonElement(): HTMLElement | null {
    return container.querySelector<HTMLElement>('[data-testid="dossier-unavailable-reason"]');
  }

  async function settle() {
    for (let i = 0; i < 20 && !container.querySelector('[data-testid="dossier-unavailable"]'); i += 1) {
      await flush();
    }
  }

  async function renderWithDossierFailure(options: { status?: number; errorCode?: string; invalidContract?: boolean }) {
    const { SpeciesDossierRequestError } = await actualDossierClient;
    mocks.fetchSpeciesDossier.mockRejectedValue(
      new SpeciesDossierRequestError('synthetic failure', options),
    );
    renderPage();
    await settle();
  }

  it('keeps a route 404 diagnostic separate from the confirmed name-resolution outcome', async () => {
    await renderWithDossierFailure({ status: 404 });
    expect(reasonElement()?.getAttribute('data-reason')).toBe('not_found');
    expect(reasonElement()?.textContent).toContain('The evidence dossier read returned not found.');
    expect(container.querySelector('[data-testid="dossier-identity-unconfirmed"]')).not.toBeNull();
    expect(container.textContent).not.toContain('No canonical taxon record exists');
  });

  it('says the service could not be reached on a 503, without claiming absence', async () => {
    await renderWithDossierFailure({ status: 503 });
    expect(reasonElement()?.getAttribute('data-reason')).toBe('service_unavailable');
    expect(reasonElement()?.textContent).toContain('could not be reached');
    expect(container.textContent).not.toContain('No canonical taxon record exists');
  });

  it('says the service could not be reached when the request itself fails', async () => {
    mocks.fetchSpeciesDossier.mockRejectedValue(new TypeError('Failed to fetch'));
    renderPage();
    await settle();
    expect(reasonElement()?.getAttribute('data-reason')).toBe('service_unavailable');
  });

  it('says the dossier is withheld on a backend identity mismatch', async () => {
    await renderWithDossierFailure({ status: 409, errorCode: 'identity_mismatch' });
    expect(reasonElement()?.getAttribute('data-reason')).toBe('identity_mismatch');
    expect(reasonElement()?.textContent).toContain('Withheld');
    expect(reasonElement()?.textContent).toContain('different taxon');
  });

  it('says the dossier is withheld when the record under this id is another species', async () => {
    mocks.fetchSpeciesById.mockResolvedValue({
      taxonomy_id: 'cattleya-labiata',
      canonical_name: 'Cattleya percivaliana',
    });
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier());
    renderPage();
    await settle();
    expect(reasonElement()?.getAttribute('data-reason')).toBe('identity_mismatch');
    expect(container.querySelectorAll('[data-testid="dossier-section"]')).toHaveLength(0);
  });

  it('gives each reason its own line', async () => {
    const seen = new Set<string>();
    for (const options of [
      { status: 404 },
      { status: 503 },
      { status: 409, errorCode: 'identity_mismatch' },
      { status: 200, invalidContract: true },
    ]) {
      await renderWithDossierFailure(options);
      seen.add(reasonElement()?.textContent ?? '');
      act(() => root.unmount());
      root = createRoot(container);
    }
    expect(seen.has('')).toBe(false);
    expect(seen.size).toBe(4);
  });

  it('renders the contract message, not a crash, for a malformed 200 from the real client', async () => {
    const { fetchSpeciesDossier } = await actualDossierClient;
    // A dossier with one rendered section missing and one with a state outside the contract.
    const malformed: Record<string, unknown> = { ...dossier(), ecology: { state: 'verified' } };
    delete malformed.morphology;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(malformed), { status: 200 })),
    );
    mocks.fetchSpeciesDossier.mockImplementation(fetchSpeciesDossier);

    renderPage();
    await settle();

    expect(reasonElement()?.getAttribute('data-reason')).toBe('invalid_contract');
    expect(reasonElement()?.textContent).toContain('did not match the dossier contract');
    expect(container.querySelectorAll('[data-testid="dossier-section"]')).toHaveLength(0);
    // The rest of the page still renders.
    expect(container.querySelector('h1')?.textContent).toBe('Cattleya labiata');
  });

  it('shows the same well-formed body from the real client as a dossier', async () => {
    const { fetchSpeciesDossier } = await actualDossierClient;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(dossier()), { status: 200 })),
    );
    mocks.fetchSpeciesDossier.mockImplementation(fetchSpeciesDossier);

    renderPage();
    for (let i = 0; i < 20 && !container.querySelector('[data-testid="dossier-section"]'); i += 1) {
      await flush();
    }

    expect(container.querySelector('[data-testid="dossier-unavailable"]')).toBeNull();
    expect(container.querySelectorAll('[data-testid="dossier-section"]').length).toBeGreaterThan(0);
  });

  it('shows no reason line when the subject is ambiguous or the link conflicts', async () => {
    mocks.fetchSpeciesById.mockResolvedValue({
      taxonomy_id: 'cattleya-labiata',
      canonical_name: 'Cattleya percivaliana',
    });
    mocks.fetchSpeciesDossier.mockResolvedValue(dossier());
    renderPage('/species/cattleya-labiata?name=Cattleya%20labiata');
    for (let i = 0; i < 20 && !container.querySelector('[data-testid="dossier-subject-conflict"]'); i += 1) {
      await flush();
    }
    expect(container.querySelector('[data-testid="dossier-subject-conflict"]')).not.toBeNull();
    expect(reasonElement()).toBeNull();
  });
});
