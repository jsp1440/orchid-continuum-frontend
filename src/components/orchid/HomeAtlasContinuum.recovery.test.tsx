// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AtlasMiniMapProps } from './AtlasMiniMap';
import HomeAtlasContinuum from './HomeAtlasContinuum';
const { daily, capture } = vi.hoisted(() => ({ daily: { genus: 'Alpha' }, capture: vi.fn() }));
vi.mock('@/lib/dailyGenusContext', () => ({ useDailyGenus: () => ({ genus: daily.genus, continuum: null }) }));
vi.mock('./AtlasMiniMap', async (importOriginal) => ({ ...await importOriginal<typeof import('./AtlasMiniMap')>(), default: (props: AtlasMiniMapProps) => { capture(props); return <div role="application">{props.points.length} mapped</div>; } }));
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot>, host: HTMLDivElement;
beforeEach(() => { daily.genus = 'Alpha'; capture.mockClear(); host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
const render = () => act(async () => { root.render(<MemoryRouter><HomeAtlasContinuum /></MemoryRouter>); });

const record = (id: number, genus = 'Alpha', cell = 1, lat = 12.5, lng = 45.5) => ({
  id, scientific_name: `${genus} fixture`, genus, species: 'fixture',
  location: { cell_lat: lat, cell_lng: lng, cell_deg: cell, reason: 'public-precision' },
});
const response = (items: unknown[]) => new Response(JSON.stringify({ items, scanned: items.length, next_offset: null }));

it('reads a protected genus sample, preserving coarser cells and withholding missing positions', async () => {
  const fetcher = vi.fn(async (_url: string) => response([
    record(1), record(2, 'Beta'), { ...record(3), location: null, lat: 12.34, lng: 45.67 },
  ]));
  vi.stubGlobal('fetch', fetcher);
  await render();
  const url = new URL(fetcher.mock.calls[0][0]);
  expect(url.pathname).toBe('/atlas/public/occurrences');
  expect(Object.fromEntries(url.searchParams)).toEqual({ offset: '0', limit: '500', genus: 'alpha' });
  expect(capture.mock.lastCall![0].points).toMatchObject([{ canonicalName: 'Alpha fixture', lat: 12.5, lng: 45.5, publicCellDeg: 1 }]);
  expect(host.textContent).toContain('Tap or hover over a dot');
  expect(host.querySelector('a')?.getAttribute('href')).toBe('/atlas?genera=Alpha');
});

it('keeps the homepage minimum cell for a finer server position', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => response([record(1, 'Alpha', 0.01, 12.345, 45.675)])));
  await render();
  expect(capture.mock.lastCall![0].points[0]).toMatchObject({ publicCellDeg: 0.1 });
  expect(capture.mock.lastCall![0].points[0].lat).toBeCloseTo(12.35);
  expect(capture.mock.lastCall![0].points[0].lng).toBeCloseTo(45.65);
});

it('omits the map on an empty read and never labels a late result with the new genus', async () => {
  let resolveOld!: (r: Response) => void;
  vi.stubGlobal('fetch', vi.fn((url: string) => url.includes('genus=alpha')
    ? new Promise<Response>(resolve => { resolveOld = resolve; })
    : Promise.resolve(response([]))));
  await render();
  daily.genus = 'Beta';
  await render();
  await act(async () => resolveOld(response([record(1)])));
  expect(capture).not.toHaveBeenCalled();
  expect(host.querySelector('[role=application]')).toBeNull();
  expect(host.textContent).toContain('Beta');
  expect(host.textContent).not.toContain('Alpha fixture');
});
