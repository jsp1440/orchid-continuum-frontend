// @vitest-environment jsdom
/**
 * A species whose exact name is held by two dossier records, walked through the real pages:
 * Species Dossier → Atlas scoped to the species → Calyx.
 *
 * The names and record numbers are the ones the public resolver answered `ambiguous` for on
 * 2026-12-24. THE BODIES ARE SYNTHETIC: they are the backend contract fixture
 * (`phalaenopsis-amabilis.json`) renamed, so nothing here is live evidence or a scientific
 * statement. Both records' graph identity is `ambiguous`, as the live dossiers report.
 *
 * The rule under test: a record the visitor opened on the dossier stays the record on the way
 * to the Atlas and to Calyx. The rule that must not move: with no such choice, or with a record
 * that is not this exact species, the name stays ambiguous and nothing is picked.
 *
 * This file imports no journey helper, so it runs unchanged against a revision without one.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import journeyFixture from '@/test/fixtures/species-journey/phalaenopsis-amabilis.json';
import { buildCalyxTurnContext } from '@/lib/calyxConversation';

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
vi.mock('@/components/atlas/LiveAtlasMap', () => ({ default: () => null }));
vi.mock('@/features/species-gallery/SpeciesPhotoGallery', () => ({ default: () => null }));

const { default: SpeciesDossier } = await import('@/pages/SpeciesDossier');
const { default: Atlas } = await import('@/pages/Atlas');
const { default: AtlasAwareCalyxRoute } = await import('@/components/calyx/AtlasAwareCalyxRoute');
const { AtlasFilterProvider } = await import('@/contexts/AtlasFilterContext');

type Exchange = { method: string; path: string; query: Record<string, string>; status: number; body: unknown };
const RAW = JSON.stringify((journeyFixture as { exchanges: Exchange[] }).exchanges);

/** [species, the record the visitor chooses, the other record of the same name] */
const DUPLICATES: Array<[string, string, string]> = [
  ['Vanilla albida', '682', '46399'],
  ['Catasetum barbatum', '27177', '46540'],
  ['Epidendrum secundum', '33493', '52554'],
  ['Vanilla planifolia', '773', '40447'],
];

function renamed(species: string): Exchange[] {
  const [genus, epithet] = species.split(' ');
  return JSON.parse(
    RAW.replaceAll('Phalaenopsis', genus).replaceAll('amabilis', epithet),
  ) as Exchange[];
}

function dossierBody(species: string, id: string): Record<string, unknown> {
  const body = renamed(species).find((e) => e.path === '/api/platform/species/101/dossier')!.body;
  const own = JSON.parse(JSON.stringify(body).replaceAll('calyx:101', `calyx:${id}`)) as Record<string, unknown>;
  own.identity = { ...(own.identity as Record<string, unknown>), taxon_id: id };
  own.graph_identity = {
    ...(own.graph_identity as Record<string, unknown>),
    link_state: 'ambiguous',
    older_id: Number(id),
    canonical_key: null,
    kg_node_id: null,
  };
  return own;
}

const requests: string[] = [];
/** record number → the species its dossier is really about */
let records: Record<string, string> = {};
let ambiguousName = '';
/** record numbers whose dossier read fails */
let failing: string[] = [];

function respond(input: RequestInfo | URL, init?: RequestInit): Response {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  requests.push(url.href);
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const dossier = decodeURIComponent(url.pathname).match(/^\/api\/platform\/species\/(?:calyx:)?(\d+)\/dossier$/);
  if (dossier) {
    if (failing.includes(dossier[1])) return json(503, { detail: 'Synthetic outage.' });
    const species = records[dossier[1]];
    return species ? json(200, dossierBody(species, dossier[1])) : json(404, { detail: 'No record.' });
  }
  if (url.pathname === '/api/platform/federation/resolve-species' && url.searchParams.get('name')) {
    const name = url.searchParams.get('name')!;
    const ids = Object.keys(records).filter((id) => records[id] === name);
    return json(200, {
      status: name === ambiguousName ? 'ambiguous' : 'unresolved',
      incoming_name: name, matched_name: null, match_state: 'none', taxon_id: null, canonical_dossier_url: null,
      candidates: name === ambiguousName
        ? ids.map((id) => ({ taxon_id: id, accepted_name: name, match_state: 'accepted_name' })) : [],
      partner_slug: null, reciprocal_source_url: null, explanation: 'Synthetic resolver answer.',
    });
  }
  const hit = renamed(ambiguousName).find((e) =>
    e.method === (init?.method ?? 'GET').toUpperCase() && !e.path.includes('/species/') && e.path === url.pathname &&
    Object.entries(e.query).every(([k, v]) => url.searchParams.get(k) === v));
  return hit ? json(hit.status, hit.body) : json(404, { detail: 'Not part of the fixture.' });
}

let search = '';
function Probe() {
  search = useLocation().search;
  return null;
}

function open(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <AtlasFilterProvider>
          <Probe />
          <Routes>
            <Route path="/species/:slug" element={<SpeciesDossier />} />
            <Route path="/species" element={<p>Species search</p>} />
            <Route path="/atlas" element={<Atlas />} />
            <Route path="/calyx" element={<AtlasAwareCalyxRoute />} />
          </Routes>
        </AtlasFilterProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const byName = (species: string) => `/species/${encodeURIComponent(species)}?name=${encodeURIComponent(species)}`;
const atlasLink = async () => {
  await waitFor(() => expect(screen.getAllByTestId('dossier-section').length).toBeGreaterThan(0));
  return screen.getByRole('link', { name: /View on Atlas/i });
};
async function throughAtlasToCalyx() {
  fireEvent.click(await atlasLink());
  const scope = await screen.findByTestId('atlas-species-scope');
  fireEvent.click(within(scope).getByRole('link', { name: 'Ask Calyx about this species' }));
  return screen.findByTestId('calyx-species-evidence');
}

beforeEach(() => {
  requests.length = 0;
  failing = [];
  window.sessionStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => respond(input, init)));
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe.each(DUPLICATES)('%s, held by records %s and %s', (species, chosen, other) => {
  beforeEach(() => {
    ambiguousName = species;
    records = { [chosen]: species, [other]: species };
  });

  it('does not choose between conflicting candidate parameters', async () => {
    open(`${byName(species)}&dossierCandidate=${chosen}&dossierCandidate=${other}`);
    expect(await screen.findByTestId('dossier-ambiguous')).toBeTruthy();
    expect(requests.some(url => url.includes(`/species/${chosen}/dossier`))).toBe(false);
  });

  it('IMPROVE: Calyx continues on the record the Featured Genus link opened', async () => {
    open(`${byName(species)}&dossierCandidate=${chosen}`);
    const evidence = await throughAtlasToCalyx();
    const link = await within(evidence).findByTestId('calyx-species-evidence-dossier-link');
    expect(link.getAttribute('href')).toBe(`${byName(species)}&dossierCandidate=${chosen}`);
    expect(within(evidence).queryByTestId('calyx-species-evidence-ambiguous')).toBeNull();
  });

  it('IMPROVE: Calyx continues on the record the visitor picked from the ambiguous list', async () => {
    open(byName(species));
    const list = await screen.findByTestId('dossier-ambiguous');
    fireEvent.click(within(list).getByRole('button', { name: new RegExp(`canonical taxon ${other}$`) }));
    const evidence = await throughAtlasToCalyx();
    const link = await within(evidence).findByTestId('calyx-species-evidence-dossier-link');
    expect(link.getAttribute('href')).toBe(`${byName(species)}&dossierCandidate=${other}`);
  });

  it('IMPROVE: going back from the Atlas reopens the same record', async () => {
    open(`${byName(species)}&dossierCandidate=${chosen}`);
    fireEvent.click(await atlasLink());
    const scope = await screen.findByTestId('atlas-species-scope');
    expect(within(scope).getByRole('link', { name: 'Back to the Species Dossier' }).getAttribute('href'))
      .toBe(`${byName(species)}&dossierCandidate=${chosen}`);
  });

  it('HOLD: with no choice, the name stays ambiguous in Calyx', async () => {
    const [genus] = species.split(' ');
    open(`/calyx?genus=${genus}&taxon=${species.replace(' ', '+')}&origin=atlas-species-calyx&context_is_evidence=false`);
    expect(await screen.findByTestId('calyx-species-evidence-ambiguous')).toBeTruthy();
    expect(screen.queryByTestId('calyx-species-evidence-dossier-link')).toBeNull();
  });

  it('HOLD: the record number is not put in the Atlas or Calyx address, nor in the context Calyx sends', async () => {
    open(`${byName(species)}&dossierCandidate=${chosen}`);
    await throughAtlasToCalyx();
    const [genus] = species.split(' ');
    expect(search).toBe(`?genus=${genus}&taxon=${species.replace(' ', '+')}&origin=atlas-species-calyx&context_is_evidence=false`);
    const turn = buildCalyxTurnContext({ projectId: 'p-1', uploadedFiles: [], routeSearch: search });
    expect(JSON.stringify(turn)).not.toContain(chosen);
  });

  it('HOLD: choosing a record does not unlock graph evidence the backend still calls ambiguous', async () => {
    open(`${byName(species)}&dossierCandidate=${chosen}`);
    await throughAtlasToCalyx();
    await waitFor(() => expect(requests.filter((u) => u.includes('/dossier')).length).toBeGreaterThan(1));
    expect(requests.some((u) => u.includes('/evidence-manifest'))).toBe(false);
    expect(screen.queryByTestId('manifest-source')).toBeNull();
  });
});

describe('an opened record that cannot be read', () => {
  it('is a failure with a retry in Calyx, not an ambiguity', async () => {
    ambiguousName = 'Vanilla albida';
    records = { 682: 'Vanilla albida', 46399: 'Vanilla albida' };
    open(`${byName('Vanilla albida')}&dossierCandidate=682`);
    await atlasLink();
    failing = ['682'];
    const evidence = await throughAtlasToCalyx();
    await within(evidence).findByTestId('calyx-species-evidence-unavailable');
    expect(within(evidence).queryByTestId('calyx-species-evidence-ambiguous')).toBeNull();
    failing = [];
    fireEvent.click(within(evidence).getByRole('button', { name: 'Try again' }));
    await within(evidence).findByTestId('calyx-species-evidence-opened-record');
  });
});

describe('a record that is not this species is never carried', () => {
  it('HOLD: a candidate number belonging to another species leaves the name ambiguous all the way', async () => {
    ambiguousName = 'Vanilla albida';
    records = { 682: 'Vanilla albida', 46399: 'Vanilla albida', 773: 'Vanilla planifolia' };
    open(`${byName('Vanilla albida')}&dossierCandidate=773`);
    await screen.findByTestId('dossier-ambiguous');
    expect(document.body.textContent).not.toContain('Vanilla planifolia');
    cleanup();
    open('/calyx?genus=Vanilla&taxon=Vanilla+albida&origin=atlas-species-calyx&context_is_evidence=false');
    expect(await screen.findByTestId('calyx-species-evidence-ambiguous')).toBeTruthy();
  });

  it('HOLD: a record opened for one species is not used for another', async () => {
    ambiguousName = 'Vanilla albida';
    records = { 682: 'Vanilla albida', 46399: 'Vanilla albida', 773: 'Vanilla planifolia' };
    open(`${byName('Vanilla planifolia')}&dossierCandidate=773`);
    await atlasLink();
    cleanup();
    open('/calyx?genus=Vanilla&taxon=Vanilla+albida&origin=atlas-species-calyx&context_is_evidence=false');
    expect(await screen.findByTestId('calyx-species-evidence-ambiguous')).toBeTruthy();
  });
});
