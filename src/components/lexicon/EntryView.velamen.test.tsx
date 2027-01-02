// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LexiconEntry } from '@/data/types';
import { entries as lexiconEntries } from '@/data/lexiconEntries';
import { mergeCanonicalAndFallback } from '@/lib/lexiconService';
import { EntryView } from './EntryView';

beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 }))));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const fallback = (slug: string) => lexiconEntries.find((entry) => entry.slug === slug)!;
const canonical: LexiconEntry = {
  id: 'registry-velamen', slug: 'velamen', preferred_term: 'velamen', quick_definition: 'Registry wording.',
  source_system: 'oc_concepts', relationships: [], assets: [], literature: [],
};
const show = (entry: LexiconEntry) => render(<MemoryRouter><EntryView entry={entry} onOpen={() => {}} onBrowse={() => {}} /></MemoryRouter>);

describe.each([
  ['built-in record', () => fallback('velamen')],
  ['registry record with nothing linked', () => mergeCanonicalAndFallback([canonical], [fallback('velamen')])[0]],
])('velamen page links its published micrographs: %s', (_name, entry) => {
  it('points the illustration panel at the micrographs instead of saying none exists', () => {
    show(entry());
    const link = screen.getByRole('link', { name: /see the published micrographs/i });
    expect(document.querySelector(link.getAttribute('href')!)).toBe(
      screen.getByRole('heading', { name: 'Inside an orchid root' }).closest('section'),
    );
    expect(screen.queryByText('Illustration in development')).toBeNull();
    expect(screen.getByText(/labelled teaching figure.*not been produced/i)).toBeTruthy();
  });

  it('lists the figure under connected knowledge without calling it a stored relationship', () => {
    show(entry());
    const section = screen.getByRole('heading', { name: /how this concept connects/i }).closest('section')!;
    expect(within(section).getByText(/not a stored relationship/i)).toBeTruthy();
    expect(within(section).queryByText('Stored relationships')).toBeNull();
  });

  it('lists the source paper as evidence with its licence and no expert approval', () => {
    show(entry());
    const evidence = document.getElementById('evidence')!;
    expect(within(evidence).getByRole('link', { name: /10\.1007\/s00339-020-04047-7/ }).getAttribute('href')).toBe('https://doi.org/10.1007/s00339-020-04047-7');
    expect(evidence.textContent).toMatch(/CC BY 4\.0/);
    expect(evidence.textContent).toMatch(/Review state: draft/i);
    expect(evidence.textContent).not.toMatch(/expert reviewed|approved/i);
  });
});

it('leaves the record itself and other terms unchanged', () => {
  expect(fallback('velamen').assets ?? []).toEqual([]);
  expect(fallback('velamen').literature ?? []).toEqual([]);
  show(fallback('pseudobulb'));
  expect(screen.queryByRole('link', { name: /published micrographs/i })).toBeNull();
  expect(screen.getAllByText('Illustration in development').length).toBeGreaterThan(0);
});

it('does not claim a cell direction the paper does not state', () => {
  show(fallback('velamen'));
  expect(screen.queryByText(/along the root’s length/)).toBeNull();
});
