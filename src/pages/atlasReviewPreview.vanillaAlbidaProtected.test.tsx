// @vitest-environment jsdom
/**
 * Review preview (#949, PR #1034), privacy guard: a protected Vanilla albida
 * record card never links its source, even if a source sends the record id.
 *
 * Calyx withholds source_record_id for threatened and unresolved records
 * (app/atlas_intelligence/public_occurrences.py, project_row). Here the
 * fixture rows are marked protected (one IUCN CR, the rest unassessed) but still
 * carry their ids, as a source that failed to strip them would; every card must
 * show the dataset only.
 *
 * Everything below the first paragraph describes the shared harness, copied
 * from atlasReviewPreview.vanillaAlbidaJourney.test.tsx.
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
// Protected, with the source ids still present: the first row threatened (IUCN CR), every other row
// unassessed (no IUCN code, assessment unresolved).
albidaItems.forEach((item, index) => {
  if (index === 0) {
    item.iucn_code = 'CR';
    item.threat_tier = 'CR';
  } else {
    item.iucn_code = null;
    item.threat_tier = null;
    item.assessment_resolved = false;
  }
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

describe('review preview privacy: protected records keep their source id off the card', () => {
  it('shows the dataset without a source link for threatened and unresolved Vanilla albida records', async () => {
    expect(backendConfig.ATLAS_PUBLIC_READ_OVERRIDDEN).toBe(true);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/atlas?species=Vanilla+albida']}>
          <AtlasFilterProvider>
            <LocationProbe />
            <Routes>
              <Route path="/atlas" element={<Atlas />} />
            </Routes>
          </AtlasFilterProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const scope = await screen.findByTestId('atlas-species-scope');
    await waitFor(() => expect(scope.getAttribute('data-scope-state')).toBe('present'));
    for (const point of screen.getByTestId('atlas-map-points').querySelectorAll('li')) {
      expect((point as HTMLElement).dataset.locality).toBe('');
    }
    const rows = screen.getAllByRole('button').filter((b) => b.textContent?.includes(SPECIES) && b.closest('li'));
    expect(rows.length).toBe(albidaItems.length);
    // Every card: the threatened row and the unresolved rows alike.
    for (let index = 0; index < rows.length; index += 1) {
      const current = screen.getAllByRole('button').filter((b) => b.textContent?.includes(SPECIES) && b.closest('li'));
      fireEvent.click(current[index]);
      const close = await screen.findByRole('button', { name: 'Close species card' });
      const card = close.parentElement as HTMLElement;
      await waitFor(() => expect(within(card).getByText(/GBIF · record/i)).toBeTruthy());
      expect(within(card).queryByRole('link', { name: /GBIF/i })).toBeNull();
      for (const item of albidaItems) {
        expect(card.innerHTML).not.toContain(`gbif.org/occurrence/${String(item.source_record_id)}`);
      }
      fireEvent.click(close);
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Close species card' })).toBeNull());
    }
    for (const read of seen.filter((s) => /calyx-atlas-public|\/atlas\/public\//.test(s.href))) {
      expect(read.href.startsWith(`${REVIEW_ORIGIN}${REVIEW_PATH}/`), read.href).toBe(true);
      expect(read.credentials).toBe('omit');
    }
  }, 30_000);
});
