// @vitest-environment jsdom
/**
 * The visitor journey, walked through the real pages:
 *
 *   Featured Genus → Species Dossier (Species Intelligence) → Atlas scoped to the
 *   species → Calyx with the species carried → supporting evidence with provenance
 *   → the genus in the public Knowledge Graph explorer.
 *
 * Research Station (`/research`) is members-only (ProtectedRoute; frontend
 * #786/#863): the dossier's "Continue in Research" link is checked, and its
 * route is checked to be router-authenticated, but an anonymous visitor is not
 * walked through it.
 *
 * Every backend response comes from
 * `src/test/fixtures/species-journey/phalaenopsis-amabilis.json`, which the
 * backend test `tests/test_species_journey_contract_fixture.py` produces from the
 * real FastAPI application (`app.main.app`) and compares byte for byte. The pages
 * here receive those exact bodies through `fetch`, so a backend contract change
 * that the frontend does not follow fails one side or the other.
 *
 * What is not served from that fixture, and why:
 * - the Featured Genus media window: the exhibit reads it from the Daily Genus
 *   context, which is stood in with one photograph of the same species;
 * - Supabase (species facets): a separate service the journey does not depend on,
 *   answered with empty tables;
 * - the Leaflet map: replaced by a list of the points it would draw, so the test
 *   can check that every drawn point is a public generalised cell centre.
 *
 * The fixture is a test fixture. Names are real taxa but no value in it is a
 * scientific statement. No model, provider or production service is called;
 * any request outside the fixture is answered 404 and recorded.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, matchPath, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import journeyFixture from '@/test/fixtures/species-journey/phalaenopsis-amabilis.json';
import { PUBLIC_ROUTE_PATTERNS, ROUTE_ACCESS_POLICY } from '@/lib/routeAccessPolicy';
import { buildCalyxTurnContext } from '@/lib/calyxConversation';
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

const { default: FeaturedGenusExperience } = await import('@/features/homepage-recovery/FeaturedGenusExperience');
const { default: SpeciesDossier } = await import('@/pages/SpeciesDossier');
const { default: Atlas } = await import('@/pages/Atlas');
const { default: AtlasAwareCalyxRoute } = await import('@/components/calyx/AtlasAwareCalyxRoute');
const { default: PublicKnowledgeGraph } = await import('@/pages/PublicKnowledgeGraph');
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

function renderJourney() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/homepage-recovery-preview']}>
        <AtlasFilterProvider>
          <LocationProbe />
          <Routes>
            <Route path="/homepage-recovery-preview" element={<FeaturedGenusExperience />} />
            <Route path="/species/:slug" element={<SpeciesDossier />} />
            <Route path="/species" element={<p>Species search</p>} />
            <Route path="/atlas" element={<Atlas />} />
            <Route path="/calyx" element={<AtlasAwareCalyxRoute />} />
            <Route path="/knowledge-graph" element={<PublicKnowledgeGraph />} />
          </Routes>
        </AtlasFilterProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function routePatternFor(pathname: string): string | undefined {
  return [...ROUTE_ACCESS_POLICY.keys()]
    .filter((pattern) => pattern !== '*')
    .find((pattern) => matchPath({ path: pattern, end: true }, pathname));
}

beforeEach(() => {
  requests.length = 0;
  unmatched.length = 0;
  visited.length = 0;
  mocks.daily.continuum = {
    genus: GENUS,
    media: { status: 'ok', items: [photo] },
    relationships: null,
  } as unknown as FeaturedTaxonContinuum;
  posted.length = 0;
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

describe('Featured Genus → Species Dossier → Atlas → Calyx → evidence', () => {
  it('walks the whole journey on public routes, carrying only the species, with provenance at the end', async () => {
    renderJourney();

    // 1. Featured Genus: the featured photograph's species link opens its dossier, carrying the name.
    const tile = await screen.findByRole('link', { name: `Species dossier for ${SPECIES}` });
    expect(tile.getAttribute('href')).toBe('/species/Phalaenopsis%20amabilis?name=Phalaenopsis%20amabilis');
    fireEvent.click(tile);

    // 2. Species Dossier: the name is not an id, so the resolver decides; the
    // dossier names the accepted name and reads its identity-bound evidence.
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(SPECIES));
    const dossierManifest = await screen.findByTestId('dossier-evidence-manifest');
    await waitFor(() => expect(within(dossierManifest).getAllByTestId('manifest-source').length).toBe(4));

    // Research Station is a members' workspace: the dossier offers it, and its
    // route is protected rather than silently public.
    const researchLink = screen.getByRole('link', { name: /Continue in Research/i });
    const researchPath = new URL(researchLink.getAttribute('href')!, 'https://oc.test').pathname;
    expect(researchPath).toBe('/research');
    expect(ROUTE_ACCESS_POLICY.get(routePatternFor(researchPath)!)).toBe('router-authenticated');
    expect(new URL(researchLink.getAttribute('href')!, 'https://oc.test').searchParams.get('context_is_evidence')).toBe('false');

    const atlasLink = screen.getByRole('link', { name: /View on Atlas/i });
    expect(atlasLink.getAttribute('href')).toBe('/atlas?species=Phalaenopsis+amabilis');
    fireEvent.click(atlasLink);

    // 3. Atlas scoped to the species: its genus is read through the server
    // filter, and only the species' public generalised cells are drawn.
    const scope = await screen.findByTestId('atlas-species-scope');
    await waitFor(() => expect(scope.getAttribute('data-scope-state')).toBe('present'));
    expect(within(scope).getByTestId('atlas-species-scope-summary').textContent).toBe(
      '3 public records in 2 generalised grid cells.',
    );
    const atlasPage = EXCHANGES.find((e) => e.path === '/atlas/public/occurrences')!.body as {
      items: Array<{ scientific_name: string; location: { cell_lat: number; cell_lng: number } }>;
    };
    const publicCells = atlasPage.items
      .filter((i) => i.scientific_name === SPECIES)
      .map((i) => [i.location.cell_lat, i.location.cell_lng] as const);
    const drawn = [...screen.getByTestId('atlas-map-points').querySelectorAll('li')];
    expect(drawn).toHaveLength(3);
    for (const point of drawn) {
      // Each drawn point is a public cell centre the server sent (to float
      // precision), never a source coordinate.
      const lat = Number(point.dataset.lat);
      const lng = Number(point.dataset.lng);
      expect(
        publicCells.some(([cellLat, cellLng]) => Math.abs(cellLat - lat) < 1e-9 && Math.abs(cellLng - lng) < 1e-9),
        `${lat},${lng}`,
      ).toBe(true);
      expect(point.dataset.locality).toBe('');
    }
    expect(document.body.textContent).not.toMatch(/3\.41|101\.12|3\.43|101\.17|-6\.21|106\.84/);

    const askCalyx = within(scope).getByRole('link', { name: 'Ask Calyx about this species' });
    expect(askCalyx.getAttribute('href')).toBe(
      '/calyx?genus=Phalaenopsis&taxon=Phalaenopsis+amabilis&origin=atlas-species-calyx&context_is_evidence=false',
    );
    fireEvent.click(askCalyx);

    // 4. Calyx: the species arrives as navigation context only, and the turn
    // context Calyx would send carries the subject and nothing else.
    await screen.findByText('Continuing from the Atlas species view');
    const turn = buildCalyxTurnContext({ projectId: 'p-1', uploadedFiles: [], routeSearch: currentLocation.search }) as {
      route_context?: Record<string, unknown>;
    };
    expect(turn.route_context).toEqual({
      origin: 'atlas-species-calyx',
      featured_taxon: { rank: 'genus', accepted_name: GENUS },
      taxon: SPECIES,
      taxon_source: 'atlas-species-calyx',
      taxon_is_evidence: false,
    });

    // Asking with no sign-in and no model: the conversation request carries the
    // bounded subject only, the backend answers 401, and the page says a
    // sign-in is needed. No answer is shown and no turn is sent.
    // The workspace reads the arrival from window.location, as it does under the
    // app's BrowserRouter; under MemoryRouter that has to be set to match.
    window.history.replaceState(null, '', `${currentLocation.pathname}${currentLocation.search}`);
    const box = screen.getByPlaceholderText(/Message Calyx/);
    fireEvent.change(box, { target: { value: 'What is recorded about its pollinators?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    const refusal = await screen.findByRole('alert');
    expect(refusal.textContent).toMatch(/sign in/i);
    expect(posted).toHaveLength(1);
    expect(new URL(posted[0].url).pathname).toBe('/api/calyx/speak/conversations');
    const sentContext = (posted[0].body as { context: { route_context: unknown } }).context;
    expect(sentContext.route_context).toEqual(turn.route_context);
    expect(JSON.stringify(sentContext)).not.toMatch(/cell_|lat|lng|locality|Testland|oc_graph|9101/);
    expect(requests.some((url) => url.includes('/turns'))).toBe(false);

    // 5. Supporting evidence, read without a model: every source names its
    // evidence class, its review standing and its provenance, and graph
    // candidates are never shown as accepted facts.
    const evidence = await screen.findByTestId('calyx-species-evidence');
    expect(within(evidence).getByTestId('calyx-species-evidence-no-model').textContent).toMatch(/No language model was asked/);
    await waitFor(() => expect(within(evidence).getAllByTestId('manifest-source').length).toBe(4));
    const sources = within(evidence).getAllByTestId('manifest-source').map((node) => ({
      evidenceClass: node.getAttribute('data-evidence-class'),
      review: node.getAttribute('data-review-standing'),
      reviewText: within(node).getByTestId('manifest-source-review').textContent,
      provenance: within(node).getByTestId('manifest-source-provenance').textContent,
    }));
    expect(sources).toEqual(expect.arrayContaining([
      expect.objectContaining({ evidenceClass: 'cited_pollination_record', review: 'reviewed', reviewText: 'Reviewed' }),
      expect.objectContaining({ evidenceClass: 'observation_flower_visit', review: 'candidate', reviewText: 'Unreviewed graph candidate — not an accepted fact' }),
      expect.objectContaining({ evidenceClass: 'checklist_remark', review: 'candidate' }),
      expect.objectContaining({ evidenceClass: 'association', review: 'candidate', reviewText: 'Review state unknown — graph candidate, not an accepted fact' }),
    ]));
    for (const source of sources) expect(source.provenance).toMatch(/^Source: oc_graph\.kg_edges · oc_graph\.kg_edges:910[1-4]$/);
    expect(within(evidence).getByTestId('manifest-evidence-class-boundary').textContent).toMatch(
      /no experimental-evidence or validated-causal-attribution class/,
    );
    const dossierBack = within(evidence).getByTestId('calyx-species-evidence-dossier-link');
    expect(dossierBack.getAttribute('href')).toBe('/species/Phalaenopsis%20amabilis?name=Phalaenopsis%20amabilis&dossierCandidate=101');

    // 6. The genus in the public Knowledge Graph: the explorer opens on the
    // carried genus and reads the governed public traversal, showing counts and
    // the genus-to-species links with their graph edge and source record.
    const graphLink = within(evidence).getByTestId('calyx-species-evidence-graph-link');
    expect(graphLink.getAttribute('href')).toBe('/knowledge-graph?genus=Phalaenopsis');
    fireEvent.click(graphLink);
    await screen.findByRole('heading', { name: `Connected evidence for ${GENUS}` });
    const speciesLink = await screen.findByRole('link', { name: SPECIES });
    expect(speciesLink.getAttribute('href')).toBe('/species/Phalaenopsis%20amabilis');
    expect(speciesLink.parentElement?.textContent).toMatch(/Graph edge 8001 · taxonomy_species record 101/);
    expect(requests.some((url) => url.includes('/api/knowledge-graph/genus/Phalaenopsis?depth=2&limit=500&offset=0'))).toBe(true);

    // Every step was a public route, classified as such.
    const steps = [...new Set(visited.map((entry) => new URL(entry, 'https://oc.test').pathname))];
    expect(steps).toEqual(['/homepage-recovery-preview', '/species/Phalaenopsis%20amabilis', '/atlas', '/calyx', '/knowledge-graph']);
    for (const step of steps) {
      const pattern = routePatternFor(decodeURIComponent(step));
      expect(pattern, step).toBeDefined();
      expect(ROUTE_ACCESS_POLICY.get(pattern!), step).toBe('public');
      expect(PUBLIC_ROUTE_PATTERNS as readonly string[]).toContain(pattern);
    }

    // NO-API: nothing reached a model provider, and no request carried a coordinate or locality.
    for (const url of requests) {
      expect(url).not.toMatch(/openai|anthropic|generativelanguage|mistral|cohere|firecrawl/i);
      expect(url).not.toMatch(/lat=|lng=|locality|coordinates/i);
    }
    // Every backend read the journey made was in the contract fixture, except
    // these, named: the Featured Genus read-ahead of further photographs (the
    // exhibit shows its honest "additional photographs unavailable" state) and
    // Calyx's deployment summaries, which depend on deployment switches.
    const outsideFixture = [
      '/api/media/genus/Phalaenopsis/species-page',
      '/api/platform/capabilities',
      '/api/platform/homepage',
    ];
    // The separate public-API service (not the Calyx backend) has no species
    // detail route for a name (frontend #932); the dossier shows its own record
    // from the Calyx dossier instead.
    const backendMisses = unmatched.filter((entry) => {
      const url = new URL(entry.slice(entry.indexOf(' ') + 1));
      return !outsideFixture.includes(url.pathname) && url.host !== 'orchid-continuum-public-api.onrender.com';
    });
    expect(backendMisses).toEqual([]);
  }, 30_000);
});
