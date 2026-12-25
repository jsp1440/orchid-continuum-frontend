// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GrandTour from './GrandTour';
import { ALL_PANELS, TOUR_PROGRESS_KEY, tourPanelIndexFromParam } from '@/lib/grandTour';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
const onStop = vi.fn();
const onClose = vi.fn();
beforeEach(() => {
  localStorage.clear(); onStop.mockClear(); onClose.mockClear();
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); localStorage.clear(); });
async function mount(initialIndex: number | null = null) {
  await act(async () => root.render(<GrandTour open onStop={onStop} onClose={onClose} initialIndex={initialIndex} />));
}
async function next() {
  const button = [...host.querySelectorAll('button')].find((item) => item.textContent?.includes('Next') || item.textContent?.includes('Begin Expedition'))!;
  await act(async () => button.click());
}

describe('mounted Atlas tour order and durable stop identity', () => {
  it('starts with the global introduction, then visits Andes and Brazil', async () => {
    await mount();
    expect(onStop.mock.lastCall?.[0].number).toBe(0);
    await next();
    expect(onStop.mock.lastCall?.[0].number).toBe(3);
    expect(host.textContent).toContain('Tropical Andes');
    expect(host.textContent).toContain('Stop 1 of 10');
    await next();
    expect(onStop.mock.lastCall?.[0].number).toBe(4);
    expect(host.textContent).toContain('Brazil');
    expect(host.textContent).toContain('Stop 2 of 10');
  });
  it('retains the destination of an old California progress value', async () => {
    localStorage.setItem(TOUR_PROGRESS_KEY, '1');
    await mount();
    expect(onStop.mock.lastCall?.[0].number).toBe(1);
    expect(host.textContent).toContain('California Floristic Province');
    expect(host.textContent).toContain('Stop 3 of 10');
    expect(localStorage.getItem(TOUR_PROGRESS_KEY)).toBe('1');
  });
  it('persists the stable Andes number and resumes it after remount', async () => {
    await mount(); await next();
    expect(localStorage.getItem(TOUR_PROGRESS_KEY)).toBe('3');
    act(() => root.unmount()); root = createRoot(host);
    await mount();
    expect(onStop.mock.lastCall?.[0].number).toBe(3);
    expect(localStorage.getItem(TOUR_PROGRESS_KEY)).toBe('3');
  });
  it('lets the numeric or slug deep-link destination override saved progress', async () => {
    localStorage.setItem(TOUR_PROGRESS_KEY, '1');
    const index = tourPanelIndexFromParam('the-mountains-that-multiply-species');
    expect(index).toBe(tourPanelIndexFromParam('3'));
    await mount(index);
    expect(onStop.mock.lastCall?.[0]).toEqual(ALL_PANELS[index!]);
    expect(onStop.mock.lastCall?.[0].number).toBe(3);
    expect(localStorage.getItem(TOUR_PROGRESS_KEY)).toBe('3');
  });
  it('does not reinterpret a malformed saved stop as a numeric prefix', async () => {
    localStorage.setItem(TOUR_PROGRESS_KEY, '3garbage');
    await mount();
    expect(onStop.mock.lastCall?.[0].number).toBe(0);
  });
  it('keeps keyboard navigation and Escape dismissal working', async () => {
    await mount();
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })));
    expect(onStop.mock.lastCall?.[0].number).toBe(3);
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
