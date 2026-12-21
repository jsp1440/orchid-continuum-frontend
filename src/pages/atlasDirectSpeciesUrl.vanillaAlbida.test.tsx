// @vitest-environment jsdom
/**
 * Review preview (#949, PR #1034): the direct Atlas URL for Vanilla albida.
 *
 * Owner report: opening the Atlas for Vanilla albida from the species page and
 * opening "the direct Atlas link" for it both fail. The dossier handoff
 * (`/atlas?species=Vanilla+albida`) is covered by
 * `atlasReviewPreview.vanillaAlbidaJourney.test.tsx`. This file covers the
 * other ways a visitor reaches the same species directly:
 *
 * - `/atlas/<species>` is a public route (`src/App.tsx`, `routeAccessPolicy`),
 *   but the Atlas never read its path segment, so `/atlas/Vanilla%20albida`
 *   and `/atlas/vanilla-albida` opened the unscoped world Atlas: no species,
 *   no scope banner, another taxon's records once zoomed in.
 * - `?species=` in any other case or separator form (`vanilla albida`,
 *   `Vanilla_albida`) was not a bounded binomial, so it was no species scope,
 *   yet still an exact-match species filter: the whole table was read and the
 *   filter matched nothing, a blank map.
 *
 * Both now land on the one canonical URL `/atlas?species=Vanilla+albida`
 * before the Atlas mounts, so every form opens the same species.
 *
 * And the deployment cause, pinned so it cannot be misread: when the review
 * host does NOT rewrite `/calyx-atlas-public/*` to Calyx, its SPA fallback
 * answers the Atlas reads with index.html and status 200. The Atlas must then
 * say the records are unavailable, never "none" and never another taxon.
 *
 * FIXTURES ONLY (the backend contract fixture renamed to Vanilla albida). This
 * proves the client wiring, not what the review host or Calyx serve live.
 */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import journeyFixture from '@/test/fixtures/species-journey/phalaenopsis-amabilis.json';

const SPECIES = 'Vanilla albida';
const GENUS = 'Vanilla';
const REVIEW_PATH = '/calyx-atlas-public';
const REVIEW_ORIGIN = 'https://review.test';

type Exchange = { method: string; path: string; query: Record<string, string>; status: number; body: unknown };

const EXCHANGES: Exchange[] = JSON.parse(
  JSON.stringify((journeyFixture as { exchanges: Exchange[] }).exchanges)
    .replaceAll('Phalaenopsis amabilis', SPECIES)
    .replaceAll('Phalaenopsis', GENUS)
    .replaceAll('amabilis', 'albida'),
) as Exchange[];
const occurrencesBody = EXCHANGES.find((e) => e.path === '/atlas/public/occurrences')!.body as {
  items: Array<Record<string, unknown>>;
};
const albidaItems = occurrencesBody.items.filter((i) => i.scientific_name === SPECIES);
// Another species of the same genus on the same page: never drawn for the scope.
occurrencesBody.items.push({
  ...albidaItems[0],
  id: '599',
  scientific_name: 'Vanilla planifolia',
  species: 'planifolia',
  taxonomy_id: '777',
  source_record_id: '8999',
});

vi.stubEnv('VITE_ATLAS_PUBLIC_READ_BASE_URL', REVIEW_PATH);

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
vi.mock('@/components/atlas/LiveAtlasMap', () => ({
  default: ({ points }: { points: Array<{ id: string; lat: number; lng: number; canonicalName: string; locality?: string }> }) => (
    <ul data-testid="atlas-map-points">
      {points.map((p) => (
        <li key={p.id} data-lat={p.lat} data-lng={p.lng} data-name={p.canonicalName} data-locality={p.locality ?? ''} />
      ))}
    </ul>
  ),
}));

const seen: string[] = [];
let reviewRewrite = true;

const INDEX_HTML = '<!doctype html><html><head><title>Orchid Continuum</title></head><body><div id="root"></div></body></html>';

function respond(input: RequestInfo | URL, init?: RequestInit): Response {
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(raw, REVIEW_ORIGIN);
  const method = (init?.method ?? 'GET').toUpperCase();
  seen.push(url.href);
  if (url.origin === REVIEW_ORIGIN && url.pathname.startsWith(`${REVIEW_PATH}/`) && !reviewRewrite) {
    // A review host with only the SPA catch-all: index.html, status 200.
    return new Response(INDEX_HTML, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
  const pathname = url.origin === REVIEW_ORIGIN && url.pathname.startsWith(`${REVIEW_PATH}/`)
    ? `/atlas/public/${url.pathname.slice(REVIEW_PATH.length + 1)}`
    : url.origin === REVIEW_ORIGIN ? '/__not-rewritten__' : url.pathname;
  const exchange = EXCHANGES.find((candidate) => {
    if (candidate.method !== method) return false;
    if (decodeURIComponent(pathname) !== decodeURIComponent(candidate.path)) return false;
    return Object.entries(candidate.query).every(([key, value]) => url.searchParams.get(key) === value) &&
      [...url.searchParams.keys()].every((key) => key in candidate.query);
  });
  if (!exchange) {
    return new Response(JSON.stringify({ detail: 'Not part of the fixture.' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
  }
  return new Response(JSON.stringify(exchange.body), { status: exchange.status, headers: { 'Content-Type': 'application/json' } });
}

const { default: AtlasRoute } = await import('@/pages/AtlasRoute');
const { AtlasFilterProvider } = await import('@/contexts/AtlasFilterContext');
const { resetOrchidContinuumCaches } = await import('@/lib/orchidContinuum');

let currentLocation = { pathname: '', search: '' };
function LocationProbe() {
  const location = useLocation();
  currentLocation = { pathname: location.pathname, search: location.search };
  return null;
}

function renderAtlas(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // The same two routes as src/App.tsx.
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <AtlasFilterProvider>
          <LocationProbe />
          <Routes>
            <Route path="/atlas" element={<AtlasRoute />} />
            <Route path="/atlas/:species" element={<AtlasRoute />} />
          </Routes>
        </AtlasFilterProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  seen.length = 0;
  reviewRewrite = true;
  resetOrchidContinuumCaches();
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

describe('direct Atlas URLs for Vanilla albida open that species (fixture results)', () => {
  it.each([
    ['/atlas?species=Vanilla+albida'],
    ['/atlas?species=Vanilla%20albida'],
    ['/atlas/Vanilla%20albida'],
    ['/atlas/vanilla-albida'],
    ['/atlas/Vanilla_albida'],
    ['/atlas?species=vanilla%20albida'],
    ['/atlas?species=Vanilla_albida'],
    ['/atlas?species=VANILLA+ALBIDA'],
  ])('%s', async (entry) => {
    renderAtlas(entry);
    const scope = await screen.findByTestId('atlas-species-scope');
    await waitFor(() => expect(scope.getAttribute('data-scope-state')).toBe('present'));
    expect(currentLocation.pathname).toBe('/atlas');
    expect(currentLocation.search).toBe('?species=Vanilla+albida');
    expect(scope.textContent).toContain(SPECIES);
    expect(within(scope).getByTestId('atlas-species-scope-summary').textContent).toBe(
      '3 public records in 2 generalised grid cells.',
    );

    // Only Vanilla albida is drawn, at the server's generalised cells, with no locality.
    const drawn = [...screen.getByTestId('atlas-map-points').querySelectorAll('li')];
    expect(drawn).toHaveLength(albidaItems.length);
    const publicCells = albidaItems.map((i) => {
      const loc = i.location as { cell_lat: number; cell_lng: number };
      return [loc.cell_lat, loc.cell_lng] as const;
    });
    for (const point of drawn) {
      expect(point.dataset.name).toBe(SPECIES);
      expect(point.dataset.locality).toBe('');
      expect(publicCells.some(([a, b]) => Math.abs(a - Number(point.dataset.lat)) < 1e-9 && Math.abs(b - Number(point.dataset.lng)) < 1e-9)).toBe(true);
    }
    expect(document.body.textContent).not.toContain('Vanilla planifolia');

    // Calyx from the scope carries exactly this species, as navigation context.
    const calyx = within(scope).getByRole('link', { name: 'Ask Calyx about this species' });
    const calyxUrl = new URL(calyx.getAttribute('href') ?? '', REVIEW_ORIGIN);
    expect(calyxUrl.searchParams.get('taxon')).toBe(SPECIES);
    expect(calyxUrl.searchParams.get('genus')).toBe(GENUS);
    expect(calyxUrl.searchParams.get('context_is_evidence')).toBe('false');

    // The species is read through its genus on the review path; nothing precise is asked for.
    expect(seen.some((href) => href === `${REVIEW_ORIGIN}${REVIEW_PATH}/occurrences?offset=0&limit=1000&genus=${GENUS}`)).toBe(true);
    for (const href of seen) expect(href).not.toMatch(/lat=|lng=|locality|coordinates/i);
  }, 30_000);

  it('leaves a path segment that is not a binomial alone (no guessed species)', async () => {
    renderAtlas('/atlas/6056');
    await waitFor(() => expect(currentLocation.pathname).toBe('/atlas/6056'));
    expect(currentLocation.search).toBe('');
    expect(screen.queryByTestId('atlas-species-scope')).toBeNull();
  });

  it('keeps an explicit ?species= over the path segment', async () => {
    renderAtlas('/atlas/Vanilla%20planifolia?species=Vanilla+albida');
    const scope = await screen.findByTestId('atlas-species-scope');
    await waitFor(() => expect(scope.getAttribute('data-scope-state')).toBe('present'));
    expect(currentLocation.pathname).toBe('/atlas');
    expect(currentLocation.search).toBe('?species=Vanilla+albida');
  }, 30_000);
});

describe('review host without the /calyx-atlas-public rewrite (deployment cause, fixture)', () => {
  it('says the records are unavailable, never none and never another taxon', async () => {
    reviewRewrite = false;
    renderAtlas('/atlas?species=Vanilla+albida');
    const scope = await screen.findByTestId('atlas-species-scope');
    await waitFor(() => expect(scope.getAttribute('data-scope-state')).toBe('unavailable'), { timeout: 15_000 });
    expect(scope.textContent).toContain(SPECIES);
    expect(screen.queryByTestId('atlas-map-points')?.querySelectorAll('li').length ?? 0).toBe(0);
    expect(document.body.textContent).not.toContain('Vanilla planifolia');
    // The SPA fallback answered every review-path read with the app shell.
    expect(seen.some((href) => href.startsWith(`${REVIEW_ORIGIN}${REVIEW_PATH}/occurrences`))).toBe(true);
  }, 30_000);
});

describe('route table', () => {
  it('mounts /atlas and /atlas/:species through AtlasRoute in src/App.tsx', () => {
    const app = readFileSync(path.resolve(__dirname, '../App.tsx'), 'utf8');
    expect(app).toMatch(/<Route path="\/atlas" element={<AtlasRoute \/>} \/>/);
    expect(app).toMatch(/<Route path="\/atlas\/:species" element={<AtlasRoute \/>} \/>/);
  });
});
