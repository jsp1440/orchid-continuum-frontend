// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ShowOsDemo from './ShowOsDemo';
import JudgeDemo from './JudgeDemo';
import SocietyCrmDemo from './SocietyCrmDemo';
import VolunteerDemo from './VolunteerDemo';

/**
 * The four Calyx product demos, rendered and driven through their controls.
 * Each must label itself synthetic, work without any network call, and keep
 * the rules its logic module enforces visible on screen.
 */

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(() => ({ user: null, session: null, loading: false })),
}));

vi.mock('@/contexts/AuthContext', async () => {
  const actual = await vi.importActual<typeof import('@/contexts/AuthContext')>('@/contexts/AuthContext');
  return { ...actual, useAuth: mocks.useAuth };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
const fetchSpy = vi.fn(() => Promise.reject(new Error('network is not allowed in demos')));

async function mount(node: React.ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<MemoryRouter>{node}</MemoryRouter>);
  });
}

const text = () => container.textContent ?? '';
const byTestId = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement;

function button(label: string, scope: ParentNode = container): HTMLButtonElement {
  const found = [...scope.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
  if (!found) throw new Error(`no button "${label}"`);
  return found as HTMLButtonElement;
}

async function click(el: HTMLElement) {
  await act(async () => {
    el.click();
  });
}

async function change(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  await act(async () => {
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
}

beforeEach(() => {
  fetchSpy.mockClear();
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe('ShowOS demo page', () => {
  it('labels itself synthetic and does not claim live data', async () => {
    await mount(<ShowOsDemo />);
    expect(container.querySelectorAll('[data-testid="synthetic-demo-banner"]')).toHaveLength(2);
    expect(text()).toContain('Synthetic Spring Orchid Show (demo)');
    expect(text()).not.toMatch(/Live data/i);
  });

  it('checks an entry in, stages it with a tag, and freezes the desk when locked', async () => {
    await mount(<ShowOsDemo />);
    const row = () => byTestId('entry-E-005');
    expect(byTestId('count-staged').textContent).toBe('3');
    await click(button('Check in', row()));
    await click(button('Stage + tag', row()));
    expect(row().textContent).toContain('T-P01-002');
    expect(byTestId('count-staged').textContent).toBe('4');

    await click(button('Lock judging'));
    expect(byTestId('judging-lock-state').textContent).toBe('Judging locked');
    await click(button('Check in', byTestId('entry-E-007')));
    expect(text()).toContain('Judging is locked: the entry desk is frozen.');
    expect(byTestId('entry-E-007').textContent).toContain('Registered');
  });

  it('registers a new entry from the form', async () => {
    await mount(<ShowOsDemo />);
    await change(container.querySelector('input[placeholder="e.g. Cattleya sp."]') as HTMLInputElement, 'Laelia anceps');
    await click(button('Register entry'));
    expect(byTestId('entry-E-010').textContent).toContain('Laelia anceps');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('Judge demo page', () => {
  it('completes a blind panel and records a human decision', async () => {
    await mount(<JudgeDemo />);
    expect(text()).toContain('Exhibitor withheld from judges.');
    expect(byTestId('panel-Plant 7Q').textContent).toContain('2/3 cards');
    expect(byTestId('panel-Plant 7Q').textContent).toContain('No total is shown from a partial panel');

    const scores: Record<string, string> = {
      Form: '27', Color: '13', 'Substance/Texture': '13', Size: '8', Floriferousness: '12', 'Stem and Presentation': '12',
    };
    for (const [criterion, value] of Object.entries(scores)) {
      await change(container.querySelector(`input[aria-label="${criterion}"]`) as HTMLInputElement, value);
    }
    expect(byTestId('card-total').textContent).toContain('Total 85 / 100');
    await click(button('Submit scorecard'));
    expect(byTestId('panel-Plant 7Q').textContent).toContain('Mean 84.3');
    expect(byTestId('panel-Plant 7Q').textContent).toContain('indicative band AM (arithmetic, not an award)');

    const panel = byTestId('panel-Plant 7Q');
    await change(panel.querySelector('select') as HTMLSelectElement, 'No award');
    await click(button('Record panel decision', panel));
    expect(byTestId('panel-Plant 7Q').textContent).toContain('Panel decision recorded: No award');
    expect((container.querySelector('input[aria-label="Form"]') as HTMLInputElement).disabled).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('Society CRM demo page', () => {
  it('renews a lapsed member and refuses the other tenant', async () => {
    await mount(<SocietyCrmDemo />);
    expect(text()).toContain('Synthetic Orchid Society A');
    const lapsed = byTestId('member-soc-a-m4');
    expect(lapsed.textContent).toContain('lapsed');
    await click(button('Record renewal', lapsed));
    expect(byTestId('member-soc-a-m4').textContent).toContain('active');
    expect(byTestId('member-soc-a-m4').textContent).toContain('2027-12-10');
    expect(text()).toContain('soc-a-m4: renewed to 2027-12-10');

    await change(container.querySelector('select[aria-label="Society"]') as HTMLSelectElement, 'soc-b');
    expect(text()).toContain('You are not staff of this society.');
    expect(container.querySelector('[data-testid^="member-soc-b"]')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('Volunteer demo page', () => {
  it('assigns, refuses a full shift, and checks in', async () => {
    await mount(<VolunteerDemo />);
    expect(byTestId('coverage-summary').textContent).toBe('6 open slots across 5 shifts.');
    const assignButtons = [...container.querySelectorAll('button')].filter((b) => b.textContent === 'Assign');
    // s1 (Entry desk, Sat) has room for one more; default pick V-01 is already on it.
    await click(assignButtons[0]);
    expect(text()).toContain('Volunteer V-01 is already on this shift.');
    await change(container.querySelector('select[aria-label="Volunteer for s1"]') as HTMLSelectElement, 'Volunteer V-05');
    await click(assignButtons[0]);
    expect(byTestId('coverage-summary').textContent).toBe('5 open slots across 5 shifts.');

    const s2 = container.querySelector('[aria-label="Assigned to s2"]') as HTMLElement;
    await click(button('Check in', s2));
    expect(s2.textContent).toContain('checked in');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
