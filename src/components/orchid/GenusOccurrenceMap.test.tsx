// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ fetch: vi.fn(), factory: vi.fn(), ready: true, failed: false }));
vi.mock('@/hooks/useGlobeGl', () => ({ default: () => ({ Globe: mocks.factory, ready: mocks.ready, failed: mocks.failed }) }));
vi.mock('@/lib/ocBackend', () => ({ fetchGenusOccurrences: mocks.fetch }));
import GenusOccurrenceMap from './GenusOccurrenceMap';
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  mocks.fetch.mockReset().mockResolvedValue([]); mocks.factory.mockReset(); mocks.ready = true; mocks.failed = false;
  mocks.factory.mockImplementation(() => () => { throw new Error('WebGL unavailable'); });
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1)); vi.stubGlobal('cancelAnimationFrame', vi.fn());
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
async function mount(genus = 'Synthetic') {
  const props = { genus, regions: [] as string[] };
  await act(async () => root.render(<GenusOccurrenceMap {...props} />));
}
function flatMap() { return [...host.querySelectorAll('svg')].find((svg) => svg.getAttribute('viewBox') === '0 0 100 50'); }
function globeButton() { return [...host.querySelectorAll('button')].find((button) => button.textContent?.includes('Globe'))!; }
describe('retained occurrence map fallback', () => {
  it('falls back to the flat map when WebGL construction throws', async () => {
    await mount();
    expect(flatMap()).toBeDefined();
    expect(globeButton().disabled).toBe(true);
    expect(host.textContent).toContain('0 Synthetic records');
    expect(host.textContent).not.toContain('Loading globe');
  });
  it('also falls back when the library loader reports failure', async () => {
    mocks.ready = false; mocks.failed = true;
    await mount();
    expect(mocks.factory).not.toHaveBeenCalled();
    expect(flatMap()).toBeDefined();
    expect(globeButton().disabled).toBe(true);
  });
  it('plots only returned records, with no generated partner or region markers', async () => {
    mocks.fetch.mockResolvedValue([{ lat: 10, lng: 20, species: 'Synthetic example' }]);
    await mount();
    const map = flatMap()!;
    expect(map.querySelectorAll('circle')).toHaveLength(2);
    expect(host.textContent).toContain('1 Synthetic records');
    expect(host.textContent).not.toMatch(/pollinator|fungal|partners/i);
  });
  it('retains the normal globe path and forwards only returned points', async () => {
    const instance: Record<string, ReturnType<typeof vi.fn>> = {};
    for (const name of ['globeImageUrl', 'bumpImageUrl', 'backgroundColor', 'showAtmosphere', 'atmosphereColor', 'atmosphereAltitude', 'pointAltitude', 'pointRadius', 'pointResolution', 'pointsTransitionDuration', 'pointOfView', 'width', 'height', 'pointsData', 'pointLat', 'pointLng', 'pointColor', 'pointLabel']) instance[name] = vi.fn(() => instance);
    instance.controls = vi.fn(() => null); instance._destructor = vi.fn();
    mocks.factory.mockImplementation(() => () => instance);
    mocks.fetch.mockResolvedValue([{ lat: 10, lng: 20, species: 'Synthetic example' }]);
    await mount();
    expect(globeButton().disabled).toBe(false);
    expect(instance.pointsData).toHaveBeenLastCalledWith([{ lat: 10, lng: 20, name: 'Synthetic example' }]);
  });
});
