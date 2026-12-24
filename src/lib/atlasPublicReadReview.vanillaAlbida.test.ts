// @vitest-environment jsdom
/**
 * Review-only routing of the three public Atlas reads (#949, PR #1034).
 *
 * On the isolated Render review site the Atlas reads were sent to the Calyx
 * origin, whose allowlist (shared with Mission Control) does not include the
 * review host. VITE_ATLAS_PUBLIC_READ_BASE_URL lets a review build send ONLY
 * those three reads to a same-origin path that the review host rewrites to
 * Calyx's `/atlas/public/*`. Production (variable unset) is unchanged.
 *
 * FIXTURES ONLY: every record and coordinate here is synthetic. This proves the
 * routing, the absence of credentials and that the client keeps the server's
 * generalised cells; it does NOT prove the review site or Calyx serve live
 * Vanilla albida records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => {
  const query = {
    select: () => query,
    order: () => query,
    not: () => query,
    limit: () => query,
    range: () => query,
    eq: () => query,
    then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve),
  };
  return { supabase: { from: () => query } };
});

const CALYX = 'https://orchid-calyx-backend.onrender.com';
const REVIEW_PATH = '/calyx-atlas-public';
const OWNER_KEY = 'calyx_owner_session_bearer_v1';
const LOCALITY_SECRET = 'Ridge trail behind the ranger station';

function vanillaAlbida(i: number) {
  return {
    id: `va-${i}`,
    scientific_name: 'Vanilla albida',
    accepted_name: 'Vanilla albida',
    genus: 'Vanilla',
    species: 'albida',
    country: 'Testland',
    region: 'North',
    year: 2004,
    source_dataset: 'GBIF',
    source_record_id: `fixture-va-${i}`,
    verified: true,
    conservation_status: null,
    iucn_code: null,
    assessment_resolved: false,
    location: {
      cell_lat: 3.05,
      cell_lng: 101.05,
      cell_deg: 0.1,
      cell_km: 11,
      generalised: true,
      reason: 'unresolved-assessment',
      notice: 'Location generalised to about 11 km because the Continuum could not resolve a conservation assessment for this name.',
    },
  };
}

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

type Call = { url: string; credentials?: RequestCredentials; authorization: string | null };

describe('resolveAtlasPublicReadBase', () => {
  it('keeps the production default when unset or unsafe', async () => {
    const { resolveAtlasPublicReadBase } = await import('./backendConfig');
    const fallback = `${CALYX}/atlas/public`;
    for (const bad of [
      undefined,
      '',
      '   ',
      '/',
      '//evil.example/atlas',
      'http://plain.example/atlas',
      'https://user:pw@proxy.example/atlas',
      'https://proxy.example/atlas?x=1',
      '/calyx-atlas-public/../api/mission-control',
      '/calyx-atlas-public/%2e%2e/api/mission-control',
      '/calyx-atlas-public#x',
      `${CALYX}/somewhere-else`,
      'not a url',
    ]) {
      expect(resolveAtlasPublicReadBase(bad, CALYX)).toBe(fallback);
    }
    expect(resolveAtlasPublicReadBase('/calyx-atlas-public/', CALYX)).toBe('/calyx-atlas-public');
    expect(resolveAtlasPublicReadBase('https://review-proxy.example/atlas/public/', CALYX)).toBe(
      'https://review-proxy.example/atlas/public',
    );
  });
});

describe('public Atlas reads', () => {
  let calls: Call[];

  beforeEach(() => {
    vi.resetModules();
    calls = [];
    sessionStorage.setItem(OWNER_KEY, 'owner-bearer-must-not-leak');
    delete (window as { __calyxOwnerSessionTransportInstalled?: boolean }).__calyxOwnerSessionTransportInstalled;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // Stub the NATIVE fetch before backendConfig installs its owner transport,
    // so the calls seen here are exactly what would go on the wire.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
        const url = String(input);
        calls.push({ url, credentials: init.credentials, authorization: new Headers(init.headers).get('Authorization') });
        if (url.includes('/curated-occurrences')) return json({ total: 0, items: [] });
        const items = [0, 1, 2].map(vanillaAlbida);
        return json({ total: 3, offset: 0, limit: 1000, scanned: 3, returned: 3, next_offset: null, items });
      }),
    );
    window.fetch = globalThis.fetch;
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('production default is unchanged: Calyx /atlas/public, request options untouched', async () => {
    vi.stubEnv('VITE_ATLAS_PUBLIC_READ_BASE_URL', '');
    const cfg = await import('./backendConfig');
    expect(cfg.ATLAS_PUBLIC_OCCURRENCES_URL).toBe(`${cfg.CALYX_BACKEND_BASE_URL}/atlas/public/occurrences`);
    expect(cfg.ATLAS_PUBLIC_CURATED_URL).toBe(`${cfg.CALYX_BACKEND_BASE_URL}/atlas/public/curated-occurrences`);
    expect(cfg.ATLAS_PUBLIC_CELLS_URL).toBe(`${cfg.CALYX_BACKEND_BASE_URL}/atlas/public/cells`);
    expect(cfg.ATLAS_PUBLIC_READ_OVERRIDDEN).toBe(false);
    const init = { headers: { Accept: 'application/json' } };
    expect(cfg.atlasPublicReadInit(init)).toBe(init);
  });

  it('review build loads Vanilla albida through the review path with no credentials, keeping generalised cells', async () => {
    vi.stubEnv('VITE_ATLAS_PUBLIC_READ_BASE_URL', REVIEW_PATH);
    const cfg = await import('./backendConfig');
    expect(cfg.ATLAS_PUBLIC_READ_OVERRIDDEN).toBe(true);
    // Only the Atlas reads move; Calyx itself (Mission Control, chat) does not.
    expect(cfg.CALYX_BACKEND_BASE_URL).toBe(CALYX);

    const oc = await import('./orchidContinuum');
    oc.resetOrchidContinuumCaches();
    const load = await oc.fetchAtlasGenusPoints('Vanilla');
    const cells = await oc.fetchAtlasCells({ resolution: 1, genus: 'Vanilla' });
    void cells;

    const atlasCalls = calls.filter((c) => c.url.includes('occurrences') || c.url.includes('/cells'));
    expect(atlasCalls.length).toBeGreaterThanOrEqual(2);
    for (const c of atlasCalls) {
      expect(c.url.startsWith(`${REVIEW_PATH}/`)).toBe(true);
      expect(c.url).not.toContain(CALYX);
      expect(c.credentials).toBe('omit');
      expect(c.authorization).toBeNull();
    }
    expect(atlasCalls.some((c) => c.url.startsWith(`${REVIEW_PATH}/occurrences?`) && c.url.includes('genus=Vanilla'))).toBe(true);
    expect(atlasCalls.some((c) => c.url.startsWith(`${REVIEW_PATH}/cells?`))).toBe(true);

    expect(load.failed).toBe(false);
    const albida = load.points.filter((p) => p.canonicalName === 'Vanilla albida' || `${p.genus} ${p.species}` === 'Vanilla albida');
    expect(albida).toHaveLength(3);
    for (const p of albida) {
      expect(p.acceptedName ?? 'Vanilla albida').toBe('Vanilla albida');
      // The server's cell centre and notice, nothing finer.
      expect(p.lat).toBe(3.05);
      expect(p.lng).toBe(101.05);
      expect(p.publicCellDeg).toBe(0.1);
      expect(p.locationNotice).toMatch(/generalised/);
      expect(p.locality).toBeUndefined();
      expect(JSON.stringify(p)).not.toContain(LOCALITY_SECRET);
    }
  });
});
