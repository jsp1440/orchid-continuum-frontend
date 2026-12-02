// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FeaturedTaxonContinuum } from '@/lib/featuredTaxonContinuum';
import PublicCalyxGuide from './PublicCalyxGuide';

const daily = vi.hoisted(() => ({ genus: 'Cattleya', continuum: null as FeaturedTaxonContinuum | null, continuumStatus: 'ready' as 'ready' | 'loading' | 'unavailable' }));
vi.mock('@/lib/dailyGenusContext', () => ({ useDailyGenus: () => daily }));
afterEach(() => { cleanup(); daily.genus = 'Cattleya'; daily.continuum = null; daily.continuumStatus = 'ready'; });

function fixture(genus = 'Cattleya', pollinators: unknown = { hasData: true, count: 2 }): FeaturedTaxonContinuum {
  return {
    genus,
    relationships: { genus, isFallback: false, pollinators, fungi: { hasData: false, count: 0 }, geography: { hasData: true, count: null } },
    domains: [{ domain: 'taxonomy', state: 'known', nodes: 1, edges: 1 }],
  } as unknown as FeaturedTaxonContinuum;
}
function mount() { return render(<MemoryRouter><PublicCalyxGuide /></MemoryRouter>); }

describe('mounted homepage Public Calyx', () => {
  it('preserves the named homepage section and canonical non-evidence navigation with bounded context', () => {
    daily.continuum = fixture();
    mount();
    const section = screen.getByRole('region', { name: 'Ask Calyx about Cattleya' });
    expect(section.id).toBe('ask-calyx');
    expect(screen.getByRole('heading', { level: 2 }).id).toBe('home-calyx-title');
    expect(screen.getByRole('link', { name: 'Open Calyx with Cattleya context' }).getAttribute('href')).toBe('/calyx?genus=Cattleya&origin=homepage-featured-taxon&context_is_evidence=false');
    expect(screen.getByText('2 linked records')).toBeTruthy();
    expect(screen.getByText('Linked evidence available')).toBeTruthy();
    expect(screen.getByText(/No theme selected on homepage/)).toBeTruthy();
  });

  it('does not attribute stale Vanilla evidence to the Cattleya homepage', () => {
    daily.continuum = fixture('Vanilla');
    mount();
    expect(screen.queryByText('2 linked records')).toBeNull();
    expect(screen.queryByText(/documented pollinator evidence/)).toBeNull();
    expect(screen.getAllByText('Unavailable; no claim made')).toHaveLength(3);
    expect(screen.getByText(/no scientific fallback is shown/)).toBeTruthy();
  });

  it('survives malformed relationship payload and withholds private domain labels', () => {
    daily.continuum = fixture('Cattleya', null);
    daily.continuum.domains = [{ domain: 'private locality canary', state: 'known', nodes: 1, edges: 1 }] as unknown as FeaturedTaxonContinuum['domains'];
    mount();
    expect(screen.queryByText(/private locality canary/)).toBeNull();
    expect(screen.queryByText(/documented pollinator evidence/)).toBeNull();
    expect(screen.getByText('Unavailable; no claim made')).toBeTruthy();
    expect(screen.getByText('Unavailable; no fallback substituted.')).toBeTruthy();
  });

  it.each(['loading', 'unavailable'] as const)('retains %s without substituting science', (status) => {
    daily.continuumStatus = status;
    daily.continuum = fixture();
    mount();
    expect(screen.queryByText('2 linked records')).toBeNull();
    expect(screen.queryByText(/documented pollinator evidence/)).toBeNull();
    expect(screen.getByRole('link')).toBeTruthy();
  });
});
