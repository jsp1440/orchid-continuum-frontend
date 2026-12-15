// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The navigation bar on an iPad.
 *
 * Two faults, both invisible on a desktop with a mouse:
 *
 * 1. Tapping "More" opened the menu and closed it again in the same tap.
 *    A touch browser follows a tap with emulated mouse events, so the
 *    hover handler opened the menu (mouseenter) and the click handler then
 *    toggled it shut. Hover-to-open now listens only to a real mouse
 *    pointer, and the tap is left to the click handler.
 *
 * 2. The inline link row was shown from Tailwind's `lg` breakpoint (1024px).
 *    Its links are nowrap monospace labels: eight primary links, More,
 *    Favorites, Sign in and Join need roughly 880px, and the wordmark about
 *    200px more, against 944px of room inside a 1024px iPad Pro held upright
 *    (and about 1100px on an 1180px iPad Air held sideways). The fixed header
 *    clipped Sign in and Join off the right edge. The inline row now starts
 *    at `xl` (1280px); below that the menu button is used, as on a phone.
 *    jsdom has no layout engine, so this half is held as a class contract;
 *    the measured check is in e2e/mounted-layout.spec.ts.
 */

const mocks = vi.hoisted(() => ({ useAuth: vi.fn() }));

vi.mock('@/contexts/AuthContext', async () => {
  const actual = await vi.importActual<typeof import('@/contexts/AuthContext')>('@/contexts/AuthContext');
  return { ...actual, useAuth: mocks.useAuth };
});

import Navbar from './Navbar';

const SIGNED_OUT = { user: null, session: null, loading: false, signOut: vi.fn() };

let container: HTMLDivElement;
let root: Root;

async function mount() {
  mocks.useAuth.mockReturnValue(SIGNED_OUT);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>,
    );
  });
}

const moreButton = () => {
  const button = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'More');
  if (!button) throw new Error('More button not found');
  return button as HTMLButtonElement;
};

/** The More menu is open when its group headings are on the page. */
const moreMenuOpen = () => /Communities/.test(container.textContent ?? '');

async function dispatch(target: Element, event: Event) {
  await act(async () => {
    target.dispatchEvent(event);
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  vi.restoreAllMocks();
});

describe('More menu on a touch screen', () => {
  it('stays open after one tap, including the mouse events a touch browser emulates', async () => {
    await mount();
    const button = moreButton();
    expect(moreMenuOpen()).toBe(false);

    // The order a touch browser delivers for a single tap.
    await dispatch(button, new PointerEvent('pointerover', { bubbles: true, pointerType: 'touch' }));
    await dispatch(button, new MouseEvent('mouseover', { bubbles: true }));
    await dispatch(button, new MouseEvent('click', { bubbles: true }));

    expect(moreMenuOpen()).toBe(true);
  });

  it('closes on a second tap', async () => {
    await mount();
    const button = moreButton();
    await dispatch(button, new PointerEvent('pointerover', { bubbles: true, pointerType: 'touch' }));
    await dispatch(button, new MouseEvent('mouseover', { bubbles: true }));
    await dispatch(button, new MouseEvent('click', { bubbles: true }));
    await dispatch(button, new MouseEvent('click', { bubbles: true }));
    expect(moreMenuOpen()).toBe(false);
  });

  it('still opens on hover and closes on leave with a mouse', async () => {
    await mount();
    const button = moreButton();
    await dispatch(button, new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    expect(moreMenuOpen()).toBe(true);
    await dispatch(button, new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body }));
    expect(moreMenuOpen()).toBe(false);
  });
});

describe('More menu closes without a second tap on More', () => {
  async function openByTap() {
    await mount();
    const button = moreButton();
    await dispatch(button, new PointerEvent('pointerover', { bubbles: true, pointerType: 'touch' }));
    await dispatch(button, new MouseEvent('click', { bubbles: true }));
    expect(moreMenuOpen()).toBe(true);
    return button;
  }

  it('closes on a tap anywhere outside it', async () => {
    await openByTap();
    const outside = document.createElement('main');
    document.body.appendChild(outside);
    await dispatch(outside, new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    expect(moreMenuOpen()).toBe(false);
    outside.remove();
  });

  it('stays open for a tap inside the menu', async () => {
    await openByTap();
    const heading = [...container.querySelectorAll('div')].find((d) => d.textContent === 'Communities');
    expect(heading).toBeDefined();
    await dispatch(heading!, new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    expect(moreMenuOpen()).toBe(true);
  });

  it('closes on Escape and returns focus to More', async () => {
    const button = await openByTap();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    await dispatch(document.body, new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
    expect(moreMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('navigation layout at iPad widths', () => {
  it('keeps the inline link row for widths of 1280px and up, where it fits', async () => {
    await mount();
    const inlineNav = container.querySelector('header nav');
    expect(inlineNav).not.toBeNull();
    const classes = inlineNav!.className.split(/\s+/);
    expect(classes).toContain('hidden');
    expect(classes).toContain('xl:flex');
    expect(classes).not.toContain('lg:flex');
  });

  it('offers the menu button below 1280px, so a 1024px iPad gets the full menu', async () => {
    await mount();
    const toggle = container.querySelector('button[aria-label="Toggle navigation"]');
    expect(toggle).not.toBeNull();
    const wrapperClasses = toggle!.parentElement!.className.split(/\s+/);
    expect(wrapperClasses).toContain('xl:hidden');
    expect(wrapperClasses).not.toContain('lg:hidden');

    await dispatch(toggle!, new MouseEvent('click', { bubbles: true }));
    const panel = [...container.querySelectorAll('header div')].find((d) =>
      d.className.includes('max-h-[calc(100vh-4rem)]'),
    );
    expect(panel).toBeDefined();
    expect(panel!.className.split(/\s+/)).toContain('xl:hidden');
    // Every primary destination of the journey is in the menu.
    for (const label of ['Home', 'Atlas', 'Species', 'CALYX']) {
      expect(panel!.textContent).toContain(label);
    }
  });
});
