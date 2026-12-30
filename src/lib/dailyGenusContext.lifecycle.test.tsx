// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FeaturedTaxonContinuum } from './featuredTaxonContinuum';

type Snapshot = { data: { genus: string; snapshot_date: string } | null; error: null };
const mocks = vi.hoisted(() => ({ single: vi.fn(), fetch: vi.fn() }));
vi.mock('@/lib/featuredTaxonContinuum', () => ({ fetchFeaturedTaxonContinuum: mocks.fetch }));
vi.mock('@/lib/supabase', () => ({
  supabase: { from: () => ({ select: () => ({ eq: (_column: string, date: string) => ({
    // Deliberately ignores the signal: a late answer must be refused by the
    // provider itself, not only by a transport that honours cancellation.
    abortSignal: () => ({ single: () => mocks.single(date) }),
  }) }) }) },
}));
vi.stubEnv('VITE_ENABLE_DAILY_GENUS_SNAPSHOT', 'true');
const { DailyGenusProvider, useDailyGenus } = await import('./dailyGenusContext');
const { featuredGenusName } = await import('./featuredGenus');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const midnight = Date.UTC(2026, 10, 29);
const oldDate = '2026-11-28';
const newDate = '2026-11-29';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const snapshot = (genus: string, date: string): Snapshot => ({ data: { genus, snapshot_date: date }, error: null });
const exhibit = (genus: string) => ({
  genus, domains: [], relationships: null,
  media: { status: 'no_approved_media', items: [] }, graph: { status: 'unavailable' },
}) as unknown as FeaturedTaxonContinuum;

function State() {
  const { genus, continuumStatus } = useDailyGenus();
  return <p>{genus}:{continuumStatus}</p>;
}
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(midnight - 1000);
  mocks.single.mockReset();
  mocks.fetch.mockReset().mockImplementation(async (genus: string) => exhibit(genus));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});
afterAll(() => vi.unstubAllEnvs());
async function mount() {
  await act(async () => { root.render(<DailyGenusProvider><State /></DailyGenusProvider>); });
}
async function passMidnight() {
  await act(() => vi.advanceTimersByTimeAsync(1500));
}

describe('Featured Genus refresh ordering', () => {
  it.each(['success', 'failure'])('keeps the newer snapshot when an older snapshot settles with %s', async (outcome) => {
    const old = deferred<Snapshot>();
    mocks.single.mockImplementation((date: string) => date === oldDate ? old.promise : Promise.resolve(snapshot('Vanilla', newDate)));
    await mount();
    await passMidnight();
    expect(container.textContent).toBe('Vanilla:ready');
    await act(async () => {
      if (outcome === 'success') old.resolve(snapshot('Laelia', oldDate));
      else old.reject(new Error('old snapshot unavailable'));
    });
    expect(container.textContent).toBe('Vanilla:ready');
    expect(new Set(mocks.fetch.mock.calls.map(([genus]) => genus))).toEqual(new Set(['Vanilla']));
  });

  it('ignores an older hydration that completes after a newer refresh', async () => {
    const old = deferred<FeaturedTaxonContinuum>();
    mocks.single.mockImplementation(async (date: string) => snapshot(date === oldDate ? 'Laelia' : 'Vanilla', date));
    mocks.fetch.mockImplementation((genus: string) => genus === 'Laelia' ? old.promise : Promise.resolve(exhibit(genus)));
    await mount();
    await passMidnight();
    expect(container.textContent).toBe('Vanilla:ready');
    await act(async () => { old.resolve(exhibit('Laelia')); });
    expect(container.textContent).toBe('Vanilla:ready');
  });

  it('does not start hydration after the provider unmounts', async () => {
    vi.setSystemTime(midnight - 60 * 60_000); // Outside the prefetch window.
    const pending = deferred<Snapshot>();
    mocks.single.mockReturnValue(pending.promise);
    await mount();
    act(() => root.render(null));
    await act(async () => { pending.resolve(snapshot('Laelia', oldDate)); });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('initializes a later mount with the current rotation identity', async () => {
    vi.setSystemTime(midnight + 1000);
    expect(featuredGenusName(midnight + 1000)).not.toBe(featuredGenusName(midnight - 1000));
    mocks.single.mockReturnValue(new Promise(() => undefined));
    await mount();
    expect(container.textContent).toBe(`${featuredGenusName(midnight + 1000)}:loading`);
  });
});
