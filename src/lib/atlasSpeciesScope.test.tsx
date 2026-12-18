// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import AtlasSpeciesScopeBanner from '@/components/atlas/AtlasSpeciesScopeBanner';
import {
  atlasCanonicalSpeciesLocation,
  atlasGeneraToLoad,
  atlasSpeciesCalyxHref,
  atlasSpeciesDossierHref,
  atlasSpeciesScope,
  canonicalAtlasSpeciesName,
  summarizeScopedCells,
} from '@/lib/atlasSpeciesScope';
import {
  ATLAS_SPECIES_CALYX_ORIGIN,
  SPECIES_DOSSIER_CALYX_ORIGIN,
  parseSpeciesDossierCalyxContext,
  speciesDossierCalyxTurnRouteContext,
} from '@/lib/speciesDossierCalyxNavigation';

const SCOPE = { genus: 'Phalaenopsis', taxon: 'Phalaenopsis amabilis' };

describe('atlasSpeciesScope', () => {
  it('scopes exactly one bounded binomial and loads its genus', () => {
    expect(atlasSpeciesScope({ species: ['Phalaenopsis amabilis'] })).toEqual(SCOPE);
    expect(atlasGeneraToLoad({ species: ['Phalaenopsis amabilis'] })).toEqual(['Phalaenopsis']);
    expect(atlasSpeciesScope({ species: ['Phalaenopsis amabilis'], genera: ['phalaenopsis'] })).toEqual(SCOPE);
  });

  it('is not a scope for zero, several, non-binomial or contradicted species', () => {
    expect(atlasSpeciesScope({})).toBeNull();
    expect(atlasSpeciesScope({ species: [] })).toBeNull();
    expect(atlasSpeciesScope({ species: ['Phalaenopsis amabilis', 'Phalaenopsis aphrodite'] })).toBeNull();
    expect(atlasSpeciesScope({ species: ['Phalaenopsis'] })).toBeNull();
    expect(atlasSpeciesScope({ species: ['<script> x'] })).toBeNull();
    expect(atlasSpeciesScope({ species: ['Phalaenopsis amabilis'], genera: ['Cattleya'] })).toBeNull();
    // An explicit genus filter is respected as-is.
    expect(atlasGeneraToLoad({ genera: ['Cattleya'] })).toEqual(['Cattleya']);
    expect(atlasGeneraToLoad({})).toEqual([]);
  });

  it('counts public records and distinct generalised cells, skipping non-finite points', () => {
    expect(
      summarizeScopedCells([
        { lat: 3.45, lng: 101.15 },
        { lat: 3.45, lng: 101.15 },
        { lat: -7.25, lng: 110.75 },
        { lat: Number.NaN, lng: 1 },
      ]),
    ).toEqual({ records: 3, cells: 2 });
    expect(summarizeScopedCells([])).toEqual({ records: 0, cells: 0 });
  });

  it('links to Calyx with the strict Atlas origin and back to the dossier by name', () => {
    const href = atlasSpeciesCalyxHref(SCOPE)!;
    const url = new URL(href, 'https://orchidcontinuum.org');
    expect(url.pathname).toBe('/calyx');
    expect([...url.searchParams.keys()].sort()).toEqual(['context_is_evidence', 'genus', 'origin', 'taxon']);
    expect(parseSpeciesDossierCalyxContext(url.search)).toEqual({
      origin: ATLAS_SPECIES_CALYX_ORIGIN,
      genus: 'Phalaenopsis',
      taxon: 'Phalaenopsis amabilis',
      contextIsEvidence: false,
    });
    expect(speciesDossierCalyxTurnRouteContext(url.search)?.taxon_source).toBe(ATLAS_SPECIES_CALYX_ORIGIN);
    expect(atlasSpeciesDossierHref(SCOPE)).toBe(
      '/species/Phalaenopsis%20amabilis?name=Phalaenopsis%20amabilis',
    );
  });
});

describe('Atlas-origin Calyx arrival is strict', () => {
  const base = 'genus=Phalaenopsis&taxon=Phalaenopsis+amabilis&context_is_evidence=false';

  it('rejects any appended or duplicated key on the Atlas origin', () => {
    for (const extra of ['&cell_lat=3.45', '&country=Malaysia', '&occurrence_id=9', '&genus=Phalaenopsis', '&origin=atlas-species-calyx']) {
      expect(parseSpeciesDossierCalyxContext(`?${base}&origin=${ATLAS_SPECIES_CALYX_ORIGIN}${extra}`)).toBeNull();
    }
    expect(parseSpeciesDossierCalyxContext(`?${base}&origin=${ATLAS_SPECIES_CALYX_ORIGIN}&context_is_evidence=true`)).toBeNull();
  });

  it('keeps the dossier origin ignoring unknown keys, as before', () => {
    expect(
      parseSpeciesDossierCalyxContext(`?${base}&origin=${SPECIES_DOSSIER_CALYX_ORIGIN}&locality=x`)?.origin,
    ).toBe(SPECIES_DOSSIER_CALYX_ORIGIN);
    expect(parseSpeciesDossierCalyxContext(`?${base}&origin=homepage-featured-taxon`)).toBeNull();
  });
});

describe('AtlasSpeciesScopeBanner', () => {
  const points = [
    { lat: 3.45, lng: 101.15 },
    { lat: 3.45, lng: 101.15 },
    { lat: -7.25, lng: 110.75 },
  ];
  const renderBanner = (props: Partial<Parameters<typeof AtlasSpeciesScopeBanner>[0]>) =>
    render(
      <MemoryRouter>
        <AtlasSpeciesScopeBanner scope={SCOPE} points={points} load="ok" capped={false} {...props} />
      </MemoryRouter>,
    );

  it('reports complete counts as present', () => {
    renderBanner({});
    expect(screen.getByTestId('atlas-species-scope').dataset.scopeState).toBe('present');
    expect(screen.getByTestId('atlas-species-scope-summary').textContent).toBe(
      '3 public records in 2 generalised grid cells.',
    );
    expect(screen.getByText(/no exact coordinates and no locality text/i)).toBeTruthy();
  });

  it('marks partial or capped reads as incomplete', () => {
    renderBanner({ load: 'partial' });
    expect(screen.getByTestId('atlas-species-scope-summary').textContent).toMatch(/incomplete/);
  });

  it('never states absence from a failed or capped empty read', () => {
    const { unmount } = renderBanner({ points: [], load: 'failed' });
    expect(screen.getByTestId('atlas-species-scope').dataset.scopeState).toBe('unavailable');
    unmount();
    renderBanner({ points: [], capped: true });
    expect(screen.getByTestId('atlas-species-scope').dataset.scopeState).toBe('unavailable');
  });

  it('says an empty complete read is about the Atlas, not the species', () => {
    renderBanner({ points: [] });
    expect(screen.getByTestId('atlas-species-scope').dataset.scopeState).toBe('none_in_records_read');
    expect(screen.getByTestId('atlas-species-scope-summary').textContent).toMatch(/not evidence that the species does not occur/);
  });

  it('shows loading while the genus is read', () => {
    renderBanner({ load: 'loading' });
    expect(screen.getByTestId('atlas-species-scope').dataset.scopeState).toBe('loading');
  });
});

describe('direct Atlas species addresses', () => {
  it('reads one binomial in any case or separator form, and nothing else', () => {
    for (const raw of ['Vanilla albida', 'vanilla albida', 'VANILLA ALBIDA', 'vanilla-albida', 'Vanilla_albida', 'Vanilla+albida', ' Vanilla  albida ']) {
      expect(canonicalAtlasSpeciesName(raw)).toBe('Vanilla albida');
    }
    expect(canonicalAtlasSpeciesName('Neottia nidus-avis')).toBe('Neottia nidus-avis');
    for (const raw of ['6056', 'Vanilla', 'Vanilla albida Blume', 'Vanilla × tahitensis', 'oc-tax-123', '', null, undefined]) {
      expect(canonicalAtlasSpeciesName(raw)).toBeNull();
    }
  });

  it('sends a path or non-canonical query to the dossier address, and leaves the rest alone', () => {
    expect(atlasCanonicalSpeciesLocation('Vanilla albida', '')).toBe('/atlas?species=Vanilla+albida');
    expect(atlasCanonicalSpeciesLocation('vanilla-albida', '?tour=3')).toBe('/atlas?tour=3&species=Vanilla+albida');
    expect(atlasCanonicalSpeciesLocation(undefined, '?species=vanilla%20albida')).toBe('/atlas?species=Vanilla+albida');
    expect(atlasCanonicalSpeciesLocation(undefined, '?species=Vanilla+albida')).toBeNull();
    expect(atlasCanonicalSpeciesLocation(undefined, '?species=Vanilla+albida|Vanilla+planifolia')).toBeNull();
    expect(atlasCanonicalSpeciesLocation(undefined, '?genera=Vanilla')).toBeNull();
    expect(atlasCanonicalSpeciesLocation('6056', '')).toBeNull();
    // An explicit query species wins over the path segment.
    expect(atlasCanonicalSpeciesLocation('Vanilla planifolia', '?species=Vanilla+albida')).toBe('/atlas?species=Vanilla+albida');
  });
});
