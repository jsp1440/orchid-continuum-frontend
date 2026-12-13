import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('Mapbox browser token policy', () => {
  it('accepts an explicitly configured public token', async () => {
    vi.stubEnv('VITE_MAPBOX_TOKEN', 'pk.offline-test-token');
    const { mapboxConfig } = await import('./mapboxConfig');
    expect(mapboxConfig()).toMatchObject({ configured: true, token: 'pk.offline-test-token', reason: '' });
  });

  it('refuses a secret token without echoing it in the reason', async () => {
    vi.stubEnv('VITE_MAPBOX_TOKEN', 'sk.offline-test-token');
    const { mapboxConfig } = await import('./mapboxConfig');
    const config = mapboxConfig();
    expect(config).toMatchObject({ configured: false, token: null });
    expect(config.reason).not.toContain('sk.offline-test-token');
  });
});
