import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('configured API origin precedence', () => {
  it.each([
    ['https://primary.example.test', 'https://primary.example.test'],
    [undefined, 'https://fallback.example.test'],
  ])('routes the JSON request to %s or its fallback (%s)', async (primary, expected) => {
    vi.stubEnv('VITE_API_BASE_URL', primary);
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://fallback.example.test');
    // The client computes the configured origin when the module loads.
    vi.resetModules();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ fixture: true }), {
      headers: { 'Content-Type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const { API_BASE_URL, apiRequest } = await import('./api');

    expect(API_BASE_URL).toBe(expected);
    const result = await apiRequest('/api/species/featured');
    expect(result.data).toEqual({ fixture: true });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe(`${expected}/api/species/featured`);
  });
});
