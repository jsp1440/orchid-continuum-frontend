// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PREFIX, PRIVATE_PATHS, verifyReviewPublicReads } from '../../scripts/verify-review-public-reads.mjs';
import routes from './calyxPublicReadRoutes.json';
import { calyxPublicReadBase, isCalyxPublicReadPath } from './calyxPublicRead';

const CALYX = 'https://orchid-calyx-backend.onrender.com';
const BASE = '/calyx-public';
const OWNER_KEY = 'calyx_owner_session_bearer_v1';

describe('calyxPublicReadBase', () => {
  it('accepts only a plain same-origin path', () => {
    expect(calyxPublicReadBase(undefined)).toBeNull();
    expect(calyxPublicReadBase('')).toBeNull();
    expect(calyxPublicReadBase('/calyx-public/')).toBe(BASE);
    for (const unsafe of ['/', '//evil.test', 'https://evil.test/x', '/a/../b', '/a/%2e%2e', '/a?b', '/a#b', '/a\\b', 'a']) {
      expect(calyxPublicReadBase(unsafe)).toBeNull();
    }
  });
});

describe('isCalyxPublicReadPath', () => {
  it('is exactly the public journey reads', () => {
    for (const path of [
      '/api/platform/species/Vanilla%20planifolia/dossier',
      '/api/platform/species/calyx%3A773/evidence-manifest',
      '/api/platform/federation/resolve-species',
      '/api/media/genus/Catasetum/species-page',
      '/api/knowledge-graph/node/41908',
    ]) expect(isCalyxPublicReadPath(path)).toBe(true);
    for (const path of [
      '/api/mission-control/owner/session',
      '/api/calyx/speak/conversations',
      '/brain/orchestrator/status',
      '/api/platform/homepage',
      '/api/platform/species/773',
      '/api/platform/species/a/b/dossier',
      '/api/platform/species/a%2Fb/dossier',
      '/api/platform/species/%2e%2e/dossier',
      '/api/platform/species/773/dossier/x',
    ]) expect(isCalyxPublicReadPath(path)).toBe(false);
  });
});

describe('review transport for public Calyx reads', () => {
  let native: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetModules();
    delete (window as { __calyxOwnerSessionTransportInstalled?: boolean }).__calyxOwnerSessionTransportInstalled;
    sessionStorage.setItem(OWNER_KEY, 'synthetic-owner-bearer');
    vi.stubEnv('VITE_CALYX_API_URL', CALYX);
    native = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', native);
    window.fetch = globalThis.fetch;
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const sent = () => {
    const [url, init] = native.mock.calls[0] as [string, RequestInit];
    return { url, credentials: init.credentials, authorization: new Headers(init.headers).get('Authorization') };
  };
  const DOSSIER = `${CALYX}/api/platform/species/Vanilla%20planifolia/dossier?name=Vanilla+planifolia`;

  it('changes nothing when unset (production)', async () => {
    vi.stubEnv('VITE_CALYX_PUBLIC_READ_BASE', '');
    await import('./backendConfig');
    await window.fetch(DOSSIER);
    expect(sent()).toEqual({ url: DOSSIER, credentials: 'include', authorization: 'Bearer synthetic-owner-bearer' });
  });

  it('sends a public read through the page origin, without the owner bearer or cookies', async () => {
    vi.stubEnv('VITE_CALYX_PUBLIC_READ_BASE', BASE);
    await import('./backendConfig');
    await window.fetch(DOSSIER, { credentials: 'include' });
    expect(sent()).toEqual({
      url: `${BASE}/api/platform/species/Vanilla%20planifolia/dossier?name=Vanilla+planifolia`,
      credentials: 'omit',
      authorization: null,
    });
  });

  it.each([
    ['an owner route', `${CALYX}/api/mission-control/owner/session`, {}],
    ['Calyx speak', `${CALYX}/api/calyx/speak/conversations`, {}],
    ['a write to a public path', DOSSIER, { method: 'POST' }],
    ['a caller-authenticated read', DOSSIER, { headers: { Authorization: 'Bearer member' } }],
    ['another origin', `${CALYX}.evil.test/api/platform/federation/resolve-species`, {}],
  ])('never diverts %s', async (_label, url, init) => {
    vi.stubEnv('VITE_CALYX_PUBLIC_READ_BASE', BASE);
    await import('./backendConfig');
    await window.fetch(url, init);
    expect(sent().url).toBe(url);
  });
});

describe('verify-review-public-reads', () => {
  const host = (isJson: (path: string) => boolean) => async (url: string) => {
    const path = new URL(url).pathname.slice(PREFIX.length);
    return new Response('x', { headers: { 'content-type': isJson(path) ? 'application/json' : 'text/html' } });
  };
  const verify = (isJson: (path: string) => boolean) =>
    verifyReviewPublicReads({ baseUrl: 'https://review.test', routes, fetchImpl: host(isJson) as typeof fetch });

  it('passes only when exactly the public routes are rewritten', async () => {
    expect((await verify(isCalyxPublicReadPath)).passed).toBe(true);
    expect((await verify(() => false)).failures).toHaveLength(routes.length);
    // A wildcard rewrite exposes private routes and must fail.
    expect((await verify(() => true)).failures).toHaveLength(PRIVATE_PATHS.length);
  });

  it('lists every rewrite in the release notes', async () => {
    const { readFileSync } = await import('node:fs');
    const notes = readFileSync('docs/RELEASE-ONE.md', 'utf8');
    for (const route of routes) expect(notes).toContain(`| ${PREFIX}${route} | ${CALYX}${route} |`);
  });
});
