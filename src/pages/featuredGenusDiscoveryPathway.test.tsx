// @vitest-environment jsdom
/**
 * The Living Atlas discovery path, walked through the real pages:
 *
 *   homepage Genus of the Day panel → Genus Profile (Featured Genus outside the
 *   field guide) → Species Dossier → Atlas scoped to the species → the record
 *   card → the original GBIF occurrence record.
 *
 * Every backend response comes from the same contract fixture as the visitor
 * journey test (`src/test/fixtures/species-journey/phalaenopsis-amabilis.json`,
 * produced byte for byte by the backend test
 * `tests/test_species_journey_contract_fixture.py`), so this is a FIXTURE
 * walk, not a check against the live services. The homepage is represented by
 * its Genus of the Day section (`DailyGenusFeature`, as mounted by AppLayout on
 * `/`), with the Daily Genus context stood in for Phalaenopsis. The Leaflet map
 * is replaced by the list of points it would draw.
 *
 * Location privacy is checked on the way: every drawn point is a public
 * generalised cell centre, no locality text or source coordinate appears, and
 * the GBIF link is only offered for a record whose own assessment is resolved
 * and not threatened.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import journeyFixture from '@/test/fixtures/species-journey/phalaenopsis-amabilis.json';
import type { FeaturedTaxonContinuum } from '@/lib/featuredTaxonContinuum';
import type { GenusMediaItem } from '@/lib/genusMediaResolver';

const SPECIES = 'Phalaenopsis amabilis';
const GENUS = 'Phalaenopsis';

type Exchange = {
  method: string;
  path: string;
  query: Record<string, string>;
  status: number;
  body: unknown;
};
const EXCHANGES = (journeyFixture as { exchanges: Exchange[] }).exchanges;

const mocks = vi.hoisted(() => ({
  daily: { genus: 'Phalaenopsis', continuum: null as unknown, continuumStatus: 'ready' },
}));

vi.mock('@/lib/dailyGenusContext', () => ({ useDailyGenus: () => mocks.daily }));
vi.mock('@/hooks/usePrefersReducedMotion', () => ({ usePrefersReducedMotion: () => true }));
vi.mock('@/contexts/AuthContext', async () => {
  const actual = await vi.importActual<typeof import('@/contexts/AuthContext')>('@/contexts/AuthContext');
  return { ...actual, useAuth: () => ({ user: null, session: null, loading: false }) };
});
vi.mock('@/lib/supabase', () => {
  const empty = { data: [], error: null };
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'order', 'range', 'eq', 'in', 'ilike', 'limit', 'not', 'or', 'neq', 'gt', 'lt', 'is']) {
    chain[method] = () => chain;
  }
  chain.then = (resolve: (value: typeof empty) => unknown) => Promise.resolve(empty).then(resolve);
  const supabase = { from: () => chain, auth: { getSession: async () => ({ data: { session: null } }) } };
  return { supabase, default: supabase, SUPABASE_URL: 'https://supabase.test', SUPABASE_ANON_KEY: 'test', SUPABASE_IS_DEFAULT_PROJECT: false };
});
vi.mock('@/components/orchid/Navbar', () => ({ default: () => null }));
vi.mock('@/components/orchid/Footer', () => ({ default: () => null }));
vi.mock('@/components/atlas/AtlasDebugPanel', () => ({ default: () => null }));
vi.mock('@/components/atlas/GrandTour', () => ({ default: () => null }));
// The network canvas (Cytoscape) reads a fixed showcase node, not the journey's genus.
vi.mock('@/components/orchid/PublicTraversalExplorer', () => ({ default: () => null }));
vi.mock('@/components/atlas/LiveAtlasMap', () => ({
  default: ({ points }: { points: Array<{ id: string; lat: number; lng: number; locality?: string }> }) => (
    <ul data-testid="atlas-map-points">
      {points.map((p) => (
        <li key={p.id} data-lat={p.lat} data-lng={p.lng} data-locality={p.locality ?? ''} />
      ))}
    </ul>
  ),
}));
// The photograph gallery reads a separate media route and is outside this journey.
vi.mock('@/features/species-gallery/SpeciesPhotoGallery', () => ({ default: () => null }));

const { default: DailyGenusFeature } = await import('@/components/orchid/DailyGenusFeature');
const { default: GenusDetail } = await import('@/pages/GenusDetail');
const { default: SpeciesDossier } = await import('@/pages/SpeciesDossier');
const { default: Atlas } = await import('@/pages/Atlas');
const { AtlasFilterProvider } = await import('@/contexts/AtlasFilterContext');

const photo: GenusMediaItem = {
  media_id: 'journey-1',
  genus: GENUS,
  scientific_name: SPECIES,
  taxon_id: null,
  image_url: 'https://media.test/phalaenopsis-amabilis.jpg',
  thumbnail_url: '',
  source_name: 'Test media source',
  source_record_url: 'https://media.test/records/1',
  license: 'CC BY 4.0',
  attribution: 'Test photographer',
  media_kind: 'photograph',
  quality_score: null,
};

const requests: string[] = [];
const unmatched: string[] = [];

const posted: Array<{ url: string; body: unknown }> = [];

function respond(input: RequestInfo | URL, init?: RequestInit): Response {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  const method = (init?.method ?? 'GET').toUpperCase();
  requests.push(url.href);
  if (method !== 'GET') posted.push({ url: url.href, body: typeof init?.body === 'string' ? JSON.parse(init.body) : null });
  const exchange = EXCHANGES.find((candidate) => {
    if (candidate.method !== method) return false;
    if (url.pathname !== encodeURI(decodeURI(candidate.path)) && decodeURIComponent(url.pathname) !== decodeURIComponent(candidate.path)) {
      return false;
    }
    const wanted = Object.entries(candidate.query);
    return wanted.every(([key, value]) => url.searchParams.get(key) === value) &&
      [...url.searchParams.keys()].every((key) => key in candidate.query);
  });
  if (!exchange) {
    unmatched.push(`${method} ${url.href}`);
    return new Response(JSON.stringify({ detail: 'Not part of the journey fixture.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return new Response(JSON.stringify(exchange.body), {
    status: exchange.status,
    headers: { 'Content-Type': 'application/json' },
  });
}

let currentLocation = { pathname: '', search: '' };
const visited: string[] = [];
function LocationProbe() {
  const location = useLocation();
  currentLocation = { pathname: location.pathname, search: location.search };
  if (visited[visited.length - 1] !== location.pathname + location.search) visited.push(location.pathname + location.search);
  return null;
}

function renderPath() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <AtlasFilterProvider>
          <LocationProbe />
          <Routes>
            <Route path="/" element={<DailyGenusFeature />} />
            <Route path="/genus/:name" element={<GenusDetail />} />
            <Route path="/species/:slug" element={<SpeciesDossier />} />
            <Route path="/species" element={<p>Species search</p>} />
            <Route path="/atlas" element={<Atlas />} />
          </Routes>
        </AtlasFilterProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  requests.length = 0;
  unmatched.length = 0;
  visited.length = 0;
  posted.length = 0;
  mocks.daily.continuum = {
    genus: GENUS,
    media: { status: 'ok', items: [photo] },
    domains: [],
    relationships: null,
  } as unknown as FeaturedTaxonContinuum;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => respond(input, init)));
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
    observe() { this.callback([{ isIntersecting: true }]); }
    disconnect() {}
    unobserve() {}
  });
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type PublicItem = {
  taxonomy_id: string;
  id: string;
  scientific_name: string;
  source_dataset: string;
  source_record_id: string | null;
  iucn_code: string | null;
  assessment_resolved: boolean;
  location: { cell_lat: number; cell_lng: number };
};

describe('Living Atlas discovery path: homepage → Featured Genus → dossier → Atlas → GBIF record', () => {
  it('reaches the original GBIF record from the homepage on public routes, by name, without exposing a locality', async () => {
    renderPath();

    // 1. Homepage Genus of the Day: its research profile opens the Genus Profile.
    await screen.findByRole('heading', { level: 2, name: GENUS });
    const profileLink = screen.getByRole('link', { name: /Research profile/i });
    expect(profileLink.getAttribute('href')).toBe('/genus/Phalaenopsis');
    fireEvent.click(profileLink);

    // 2. Genus Profile: Phalaenopsis is not in the curated field guide, so the
    // page lists the species the public knowledge graph records for it.
    const profile = await screen.findByTestId('live-genus-profile');
    expect(currentLocation.pathname).toBe('/genus/Phalaenopsis');
    expect(profile.textContent).not.toMatch(/yet have a detailed profile/i);
    const speciesList = await screen.findByTestId('live-genus-species');
    expect(within(speciesList).getByText('Graph edge 8001 · taxonomy_species record 101')).toBeTruthy();
    const speciesLink = within(speciesList).getByRole('link', { name: SPECIES });
    expect(speciesLink.getAttribute('href')).toBe('/species/Phalaenopsis%20amabilis?name=Phalaenopsis%20amabilis');
    fireEvent.click(speciesLink);

    // 3. Species Dossier, resolved by name to the accepted taxon.
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(SPECIES));
    const atlasLink = screen.getByRole('link', { name: /View on Atlas/i });
    expect(atlasLink.getAttribute('href')).toBe('/atlas?species=Phalaenopsis+amabilis');
    fireEvent.click(atlasLink);

    // 4. Atlas scoped to the species: only public generalised cells are drawn.
    const scope = await screen.findByTestId('atlas-species-scope');
    await waitFor(() => expect(scope.getAttribute('data-scope-state')).toBe('present'));
    const atlasItems = (EXCHANGES.find((e) => e.path === '/atlas/public/occurrences')!.body as { items: PublicItem[] }).items;
    const speciesItems = atlasItems.filter((item) => item.scientific_name === SPECIES);
    const drawn = [...screen.getByTestId('atlas-map-points').querySelectorAll('li')];
    expect(drawn.length).toBe(speciesItems.length);
    for (const point of drawn) {
      expect(speciesItems.some((item) =>
        Math.abs(item.location.cell_lat - Number(point.dataset.lat)) < 1e-9 &&
        Math.abs(item.location.cell_lng - Number(point.dataset.lng)) < 1e-9)).toBe(true);
      expect(point.dataset.locality).toBe('');
    }

    // 5. The record list opens a record card.
    const rows = (await screen.findAllByRole('button')).filter((button) =>
      button.textContent?.includes(SPECIES) && button.closest('ul'));
    expect(rows.length).toBe(speciesItems.length);
    fireEvent.click(rows[0]);
    const recordLabel = await screen.findByText(/^Atlas record · /);
    const recordId = recordLabel.textContent!.replace(/^Atlas record · /, '').trim();
    const item = speciesItems.find((candidate) => candidate.id === recordId);
    expect(item, `card record ${recordId}`).toBeDefined();
    const card = recordLabel.closest('div.relative') as HTMLElement;
    expect(card).not.toBeNull();

    // 6. The original GBIF record: the card links the record's own GBIF
    // occurrence (the record is assessed and not threatened).
    expect(item!.source_dataset).toBe('gbif_occurrence');
    expect(item!.assessment_resolved).toBe(true);
    expect(item!.iucn_code).toBe('LC');
    const gbif = within(card).getByRole('link', { name: new RegExp(`GBIF · ${item!.source_record_id}`) });
    expect(gbif.getAttribute('href')).toBe(`https://www.gbif.org/occurrence/${item!.source_record_id}`);
    expect(gbif.getAttribute('rel')).toContain('noopener');

    // The card goes back to the dossier by name, and shows no coordinate or locality.
    expect(within(card).getByRole('link', { name: 'Open Species Card' }).getAttribute('href')).toBe(
      `/species/Phalaenopsis%20amabilis?name=Phalaenopsis%20amabilis&dossierCandidate=${item!.taxonomy_id}`,
    );
    expect(within(card).getByTestId('atlas-location-notice').textContent).toMatch(/Location generalised to ~\d+ km/);
    // The notice explains that locality text is withheld; no coordinate is shown.
    expect(card.textContent).not.toMatch(/3\.45|101\.15|3\.41|101\.12/);

    expect(visited.map((entry) => entry.split('?')[0])).toEqual(['/', '/genus/Phalaenopsis', '/species/Phalaenopsis%20amabilis', '/atlas']);
    expect(posted).toEqual([]);
  }, 30_000);
});
