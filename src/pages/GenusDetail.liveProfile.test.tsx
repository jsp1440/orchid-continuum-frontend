// @vitest-environment jsdom
/**
 * Genus Profile for a genus outside the curated field guide.
 *
 * The Featured Genus rotation includes Phalaenopsis (and the backend can select
 * other genera), but the field guide has no entry for it, so the homepage's
 * "Research profile" link used to end on "We don't yet have a detailed
 * profile". The page now reads the public knowledge graph and lists the species
 * it records, each linking to its dossier by name. Nothing is invented when the
 * graph has no answer.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { GenusGraphResult } from '@/lib/knowledgeGraph';
import { genusProfileAtlasHref, genusProfileSpeciesHref } from '@/lib/genusProfileNavigation';

const graph = vi.hoisted(() => ({
  calls: [] as string[],
  next: null as null | (() => Promise<unknown>),
}));

vi.mock('@/lib/knowledgeGraph', async () => {
  const actual = await vi.importActual<typeof import('@/lib/knowledgeGraph')>('@/lib/knowledgeGraph');
  return {
    ...actual,
    fetchGenusGraphEvidence: (genus: string) => {
      graph.calls.push(genus);
      return graph.next ? graph.next() : Promise.resolve({ status: 'unavailable' });
    },
  };
});
vi.mock('@/components/orchid/Navbar', () => ({ default: () => null }));
vi.mock('@/components/orchid/Footer', () => ({ default: () => null }));
vi.mock('@/hooks/useSpeciesFavorites', () => ({
  default: () => ({ isFavorite: () => false, toggleFavorite: () => undefined, favorites: [] }),
}));

const { default: GenusDetail } = await import('@/pages/GenusDetail');
const { liveProfileGenus } = await import('@/components/orchid/LiveGenusProfile');

function okResult(genus: string, speciesLinks: Array<{ species: string; edgeId: number; taxonomyId: string }>): GenusGraphResult {
  return {
    status: 'ok',
    evidence: { genus, speciesLinks, pollinatorAssociations: [] },
  } as unknown as GenusGraphResult;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/genus/:name" element={<GenusDetail />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  graph.calls.length = 0;
  graph.next = null;
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

afterEach(() => cleanup());

describe('liveProfileGenus', () => {
  it('accepts one genus word in canonical capitalisation and nothing else', () => {
    expect(liveProfileGenus('Phalaenopsis')).toBe('Phalaenopsis');
    expect(liveProfileGenus('phalaenopsis')).toBe('Phalaenopsis');
    expect(liveProfileGenus('  PHALAENOPSIS ')).toBe('Phalaenopsis');
    for (const bad of ['', 'Phalaenopsis amabilis', '<script>', 'Phal4enopsis', 'a'.repeat(61), '../atlas']) {
      expect(liveProfileGenus(bad), bad).toBeNull();
    }
  });
});

describe('Genus Profile for a Featured Genus outside the field guide', () => {
  it('lists the graph species for Phalaenopsis, each opening its dossier by name, with its graph record', async () => {
    graph.next = () => Promise.resolve(okResult('Phalaenopsis', [
      { species: 'Phalaenopsis amabilis', edgeId: 8001, taxonomyId: '101' },
      { species: 'Phalaenopsis equestris', edgeId: 8002, taxonomyId: '102' },
    ]));
    renderAt('/genus/Phalaenopsis');

    const profile = await screen.findByTestId('live-genus-profile');
    expect(profile.getAttribute('data-genus')).toBe('Phalaenopsis');
    expect(screen.queryByText(/yet have a detailed profile/i)).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Phalaenopsis');
    expect(graph.calls).toEqual(['Phalaenopsis']);

    const list = await screen.findByTestId('live-genus-species');
    const amabilis = within(list).getByRole('link', { name: 'Phalaenopsis amabilis' });
    expect(amabilis.getAttribute('href')).toBe('/species/Phalaenopsis%20amabilis?name=Phalaenopsis%20amabilis');
    expect(within(list).getByText('Graph edge 8001 · taxonomy_species record 101')).toBeTruthy();
    expect(within(list).getAllByRole('link')).toHaveLength(2);

    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(hrefs).toEqual(expect.arrayContaining([
      genusProfileAtlasHref('Phalaenopsis'),
      genusProfileSpeciesHref('Phalaenopsis'),
    ]));
    // No authored claims: no counts, regions or descriptions the graph did not give.
    expect(profile.textContent).not.toMatch(/\bspecies count\b|native to|distribution:/i);
  });

  it('says plainly when the graph has no species, has no entry, or did not answer', async () => {
    graph.next = () => Promise.resolve(okResult('Phalaenopsis', []));
    renderAt('/genus/Phalaenopsis');
    expect((await screen.findByTestId('live-genus-species-state', {}, { timeout: 2000 })).getAttribute('data-state')).toMatch(/loading|empty/);
    await vi.waitFor(() => expect(screen.getByTestId('live-genus-species-state').getAttribute('data-state')).toBe('empty'));
    cleanup();

    graph.next = () => Promise.resolve({ status: 'not_found' });
    renderAt('/genus/Phalaenopsis');
    await vi.waitFor(() => expect(screen.getByTestId('live-genus-species-state').getAttribute('data-state')).toBe('not_found'));
    cleanup();

    graph.next = () => Promise.reject(new Error('network'));
    renderAt('/genus/Phalaenopsis');
    await vi.waitFor(() => expect(screen.getByTestId('live-genus-species-state').getAttribute('data-state')).toBe('unavailable'));
    // The continuations still work when the graph is down.
    expect(screen.getByRole('link', { name: /Atlas/ }).getAttribute('href')).toBe(genusProfileAtlasHref('Phalaenopsis'));
  });

  it('ignores a graph answer for a different genus', async () => {
    graph.next = () => Promise.resolve(okResult('Cattleya', [{ species: 'Cattleya aclandiae', edgeId: 7, taxonomyId: '123' }]));
    renderAt('/genus/Phalaenopsis');
    await vi.waitFor(() => expect(screen.getByTestId('live-genus-species-state').getAttribute('data-state')).toBe('unavailable'));
    expect(screen.queryByText('Cattleya aclandiae')).toBeNull();
  });

  it('keeps the not-found page for a segment that cannot be a genus name, without asking the graph', async () => {
    renderAt('/genus/Phalaenopsis%20amabilis');
    expect(await screen.findByText(/yet have a detailed profile/i)).toBeTruthy();
    expect(screen.queryByTestId('live-genus-profile')).toBeNull();
    expect(graph.calls).toEqual([]);
  });

  it('still renders the curated field-guide profile for a catalogued genus', async () => {
    renderAt('/genus/Cattleya');
    expect(screen.queryByTestId('live-genus-profile')).toBeNull();
    expect((await screen.findAllByText(/Cattleya/)).length).toBeGreaterThan(0);
  });
});
