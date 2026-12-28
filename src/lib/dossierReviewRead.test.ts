// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const prefix = '/calyx-dossier-public';
const calls: Array<{ url: string; init: RequestInit }> = [];
const owner = window as { __calyxOwnerSessionTransportInstalled?: boolean };
const key = 'calyx_owner_session_bearer_v1';

beforeEach(() => {
  vi.resetModules();
  calls.length = 0;
  delete owner.__calyxOwnerSessionTransportInstalled;
  sessionStorage.setItem(key, 'test-owner');
  vi.stubEnv('VITE_DOSSIER_PUBLIC_READ_BASE_URL', prefix);
  vi.stubEnv('VITE_CALYX_API_URL', 'https://calyx.test');
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), init });
    return new Response('<html>SPA fallback</html>', { headers: { 'Content-Type': 'text/html' } });
  }));
  window.fetch = globalThis.fetch;
});

afterEach(() => {
  sessionStorage.removeItem(key);
  delete owner.__calyxOwnerSessionTransportInstalled;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('limits anonymous GETs to the dossier and resolver and rejects soft 200 HTML', async () => {
  const { fetchSpeciesDossier, resolveFederatedSpecies } = await import('./speciesDossier');
  const signal = new AbortController().signal;
  for (const request of [
    () => fetchSpeciesDossier('773', signal),
    () => fetchSpeciesDossier('Vanilla planifolia', signal),
    () => resolveFederatedSpecies({ name: 'Phalaenopsis amabilis' }, signal),
    () => resolveFederatedSpecies({ taxonId: '7915' }, signal),
  ]) await expect(request()).rejects.toMatchObject({ invalidContract: true, status: 200 });

  expect(calls.map(c => c.url)).toEqual([
    prefix + '/species/773/dossier', prefix + '/species/Vanilla%20planifolia/dossier',
    prefix + '/federation/resolve-species?name=Phalaenopsis+amabilis',
    prefix + '/federation/resolve-species?taxon_id=7915',
  ]);
  for (const { init } of calls) {
    expect(init).toMatchObject({
      method: 'GET', credentials: 'omit', mode: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer', signal,
    });
    expect(new Headers(init.headers).has('authorization')).toBe(false);
  }
});

it('rejects path escapes before fetch and never proxies partner, source or other species routes', async () => {
  const { fetchSpeciesDossier, fetchSpeciesAtlas, resolveFederatedSpecies } = await import('./speciesDossier');
  for (const id of ['..', '%2e%2e', '773/../session', '773?lat=1', '773#secret', '773\\x']) {
    await expect(fetchSpeciesDossier(id)).rejects.toThrow('Invalid public dossier subject');
  }
  expect(calls).toHaveLength(0);
  await expect(fetchSpeciesAtlas('773')).rejects.toThrow();
  await expect(resolveFederatedSpecies({ partnerSlug: 'other' })).rejects.toThrow();
  await expect(resolveFederatedSpecies({ name: 'Vanilla planifolia', sourceUrl: 'https://source.test' })).rejects.toThrow();
  expect(calls).toHaveLength(3);
  for (const { url } of calls) expect(url.startsWith('https://calyx.test/api/platform/')).toBe(true);
});

it.each(['', '//other.test', 'https://other.test', '/calyx-dossier-public/..'])(
  'keeps the original direct transport for an unset or invalid setting %s', async value => {
    vi.stubEnv('VITE_DOSSIER_PUBLIC_READ_BASE_URL', value);
    const { fetchSpeciesDossier, resolveFederatedSpecies } = await import('./speciesDossier');
    await expect(fetchSpeciesDossier('773')).rejects.toThrow();
    await expect(resolveFederatedSpecies({ taxonId: '773' })).rejects.toThrow();
    expect(calls.map(c => c.url)).toEqual([
      'https://calyx.test/api/platform/species/773/dossier',
      'https://calyx.test/api/platform/federation/resolve-species?taxon_id=773',
    ]);
  },
);
