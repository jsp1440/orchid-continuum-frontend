// @vitest-environment jsdom
/**
 * Review preview (#949, PR #1034): Vanilla albida from the Species Dossier into
 * the Atlas, with the review-only public Atlas read base set.
 *
 * The review build sets VITE_ATLAS_PUBLIC_READ_BASE_URL=/calyx-atlas-public, so
 * the three public Atlas reads go to the review host's own origin, which
 * rewrites them to Calyx `/atlas/public/*`. Nothing else moves: the dossier
 * still reads Calyx directly.
 *
 * Checked here, through the real pages:
 * - the dossier opens on the accepted name and "View on Atlas" carries exactly
 *   that name;
 * - every Atlas read goes to the review path, anonymously (no cookies, no owner
 *   bearer), and none goes to the Calyx origin;
 * - the Atlas scope, the drawn points, the record list and the record card all
 *   stay on Vanilla albida (another Vanilla species on the same page is not
 *   drawn), using only the server's generalised cells;
 * - a record card links to that record's own source (GBIF occurrence by its
 *   source record id), even when the card's full-record lookup finds nothing.
 *
 * FIXTURES ONLY. Bodies are the backend contract fixture
 * (`species-journey/phalaenopsis-amabilis.json`) with the names changed to
 * Vanilla albida, plus one synthetic Vanilla planifolia row. This proves the
 * wiring; it does NOT prove the review site or Calyx serve live records.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import journeyFixture from '@/test/fixtures/species-journey/phalaenopsis-amabilis.json';

const SPECIES = 'Vanilla albida';
const GENUS = 'Vanilla';
const REVIEW_PATH = '/calyx-atlas-public';
const CALYX_ORIGIN = 'https://orchid-calyx-backend.onrender.com';
const REVIEW_ORIGIN = 'https://review.test';

type Exchange = { method: string; path: string; query: Record<string, string>; status: number; body: unknown };

// Same contract bodies, renamed to the species under review.
const EXCHANGES: Exchange[] = (
  JSON.parse(
    JSON.stringify((journeyFixture as { exchanges: Exchange[] }).exchanges)
      .replaceAll('Phalaenopsis amabilis', SPECIES)
      .replaceAll('Phalaenopsis', GENUS)
      .replaceAll('amabilis', 'albida'),
  ) as Exchange[]
);
const occurrencesExchange = EXCHANGES.find((e) => e.path === '/atlas/public/occurrences')!;
const occurrencesBody = occurrencesExchange.body as { items: Array<Record<string, unknown>>; total?: number; returned?: number };
const albidaItems = occurrencesBody.items.filter((i) => i.scientific_name === SPECIES);
// A second species of the same genus on the same page: it must not be drawn.
occurrencesBody.items.push({
  ...albidaItems[0],
  id: '599',
  scientific_name: 'Vanilla planifolia',
  species: 'planifolia',
  taxonomy_id: '777',
  source_record_id: '8999',
});
if (typeof occurrencesBody.total === 'number') occurrencesBody.total += 1;
if (typeof occurrencesBody.returned === 'number') occurrencesBody.returned += 1;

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
vi.mock('@/components/orchid/PublicTraversalExplorer', () => ({ default: () => null }));
vi.mock('@/features/species-gallery/SpeciesPhotoGallery', () => ({ default: () => null }));
vi.mock('@/components/atlas/LiveAtlasMap', () => ({
  default: ({ points }: { points: Array<{ id: string; lat: number; lng: number; canonicalName: string; locality?: string }> }) => (
    <ul data-testid="atlas-map-points">
      {points.map((p) => (
        <li key={p.id} data-lat={p.lat} data-lng={p.lng} data-name={p.canonicalName} data-locality={p.locality ?? ''} />
      ))}
    </ul>
  ),
}));

type Seen = { href: string; credentials?: RequestCredentials; authorization: string | null };
const seen: Seen[] = [];

function respond(input: RequestInfo | URL, init?: RequestInit): Response {
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(raw, REVIEW_ORIGIN);
  const method = (init?.method ?? 'GET').toUpperCase();
  seen.push({ href: url.href, credentials: init?.credentials, authorization: new Headers(init?.headers).get('Authorization') });
  // The review host's rewrite: /calyx-atlas-public/* -> Calyx /atlas/public/*.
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

const { default: SpeciesDossier } = await import('@/pages/SpeciesDossier');
const { default: Atlas } = await import('@/pages/Atlas');
const { AtlasFilterProvider } = await import('@/contexts/AtlasFilterContext');
const backendConfig = await import('@/lib/backendConfig');

let currentLocation = { pathname: '', search: '' };
function LocationProbe() {
  const location = useLocation();
  currentLocation = { pathname: location.pathname, search: location.search };
  return null;
}

beforeEach(() => {
  seen.length = 0;
  sessionStorage.setItem('calyx_owner_session_bearer_v1', 'owner-bearer-must-not-leak');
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
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('review preview: Vanilla albida, dossier into Atlas, public reads via the review path', () => {
  it('keeps the accepted species and opens a record\'s own source, with anonymous review-path Atlas reads only', async () => {
    expect(backendConfig.ATLAS_PUBLIC_READ_OVERRIDDEN).toBe(true);
    expect(backendConfig.ATLAS_PUBLIC_OCCURRENCES_URL).toBe(`${REVIEW_PATH}/occurrences`);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/species/Vanilla%20albida?name=Vanilla%20albida']}>
          <AtlasFilterProvider>
            <LocationProbe />
            <Routes>
              <Route path="/species/:slug" element={<SpeciesDossier />} />
              <Route path="/atlas" element={<Atlas />} />
            </Routes>
          </AtlasFilterProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // 1. Dossier: accepted name, and the Atlas link carries exactly it.
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(SPECIES));
    const atlasLink = await screen.findByRole('link', { name: /View on Atlas/i });
    expect(atlasLink.getAttribute('href')).toBe('/atlas?species=Vanilla+albida');
    fireEvent.click(atlasLink);

    // 2. Atlas scoped to the species, from the review path.
    const scope = await screen.findByTestId('atlas-species-scope');
    await waitFor(() => expect(scope.getAttribute('data-scope-state')).toBe('present'));
    expect(currentLocation.search).toBe('?species=Vanilla+albida');
    expect(within(scope).getByTestId('atlas-species-scope-summary').textContent).toBe(
      '3 public records in 2 generalised grid cells.',
    );
    const drawn = [...screen.getByTestId('atlas-map-points').querySelectorAll('li')];
    expect(drawn).toHaveLength(albidaItems.length);
    const publicCells = albidaItems.map((i) => {
      const loc = i.location as { cell_lat: number; cell_lng: number };
      return [loc.cell_lat, loc.cell_lng] as const;
    });
    for (const point of drawn) {
      expect(point.dataset.name).toBe(SPECIES);
      expect(point.dataset.locality).toBe('');
      const lat = Number(point.dataset.lat);
      const lng = Number(point.dataset.lng);
      expect(publicCells.some(([a, b]) => Math.abs(a - lat) < 1e-9 && Math.abs(b - lng) < 1e-9)).toBe(true);
    }
    expect(document.body.textContent).not.toContain('Vanilla planifolia');

    // 3. A record card: same species, and its source link is this record's own.
    const rows = screen.getAllByRole('button').filter((b) => b.textContent?.includes(SPECIES) && b.closest('li'));
    expect(rows.length).toBe(albidaItems.length);
    fireEvent.click(rows[0]);
    const close = await screen.findByRole('button', { name: 'Close species card' });
    const card = close.parentElement as HTMLElement;
    const sourceLink = await waitFor(() => within(card).getByRole('link', { name: /GBIF/i }));
    const recordIds = albidaItems.map((i) => String(i.source_record_id));
    const href = sourceLink.getAttribute('href') ?? '';
    expect(recordIds.map((id) => `https://www.gbif.org/occurrence/${id}`)).toContain(href);
    expect(sourceLink.getAttribute('target')).toBe('_blank');
    expect(sourceLink.getAttribute('rel')).toContain('noopener');
    const speciesCard = within(card).getByRole('link', { name: 'Open Species Card' });
    // The public Calyx feed names the subject and supplies its taxonomy candidate.
    expect(speciesCard.getAttribute('href')).toBe(
      `/species/Vanilla%20albida?name=Vanilla%20albida&dossierCandidate=${albidaItems[0].taxonomy_id}`,
    );

    // 4. Wire checks: Atlas reads only through the review path, anonymous.
    const atlasReads = seen.filter((s) => /\/atlas\/public\/|calyx-atlas-public/.test(s.href));
    expect(atlasReads.length).toBeGreaterThan(0);
    for (const read of atlasReads) {
      expect(read.href.startsWith(`${REVIEW_ORIGIN}${REVIEW_PATH}/`), read.href).toBe(true);
      expect(read.credentials).toBe('omit');
      expect(read.authorization).toBeNull();
    }
    expect(seen.some((s) => s.href.startsWith(`${CALYX_ORIGIN}/atlas/public`))).toBe(false);
    // The dossier still reads Calyx directly; only the Atlas reads moved.
    expect(seen.some((s) => s.href.startsWith(`${CALYX_ORIGIN}/api/platform/`))).toBe(true);
    for (const s of seen) expect(s.href).not.toMatch(/lat=|lng=|locality|coordinates/i);
  }, 30_000);
});
