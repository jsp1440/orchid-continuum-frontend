// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AtlasOccurrencePoint } from '@/lib/orchidContinuum';
import { pageSubject } from '@/lib/speciesDossier';
import OccurrenceCard from './OccurrenceCard';

// Synthetic navigation fixture; neither the name nor the record is scientific evidence.
const point = (canonicalName: string): AtlasOccurrencePoint => ({
  id: 'private-occurrence-id', taxonomyId: '46540', speciesId: '1744',
  canonicalName, genus: 'Cattleya', species: 'fixture-hyphen',
  lat: 0, lng: 0, locality: 'WITHHELD fixture site',
  country: '', countries: [], pollinators: [], dataset: 'Synthetic test', verified: false,
});

function Destination() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  // Use the real receiving identity boundary without changing the owned dossier page.
  return <output data-testid="subject">{JSON.stringify(pageSubject({
    slug, linkedName: params.get('name'), publicName: null,
  }))}</output>;
}

function mount(name: string) {
  return render(<MemoryRouter initialEntries={['/atlas-next']}>
    <Routes>
      <Route path="/atlas-next" element={<OccurrenceCard point={point(name)} access="public" onClose={vi.fn()} />} />
      <Route path="/species/:slug" element={<Destination />} />
    </Routes>
  </MemoryRouter>);
}

afterEach(cleanup);

describe('Atlas occurrence → species dossier subject', () => {
  it.each(['Cattleya fixture-hyphen', 'Cattleya fixture', ' Cattleya   fixture '])(
    'preserves the exact bounded name through the mounted link: %s', (input) => {
      mount(input);
      const name = input.trim().replace(/\s+/g, ' ');
      const link = screen.getByRole('link', { name: 'Open the species record →' });
      const url = new URL(link.getAttribute('href')!, 'https://example.test');
      expect(decodeURIComponent(url.pathname.slice('/species/'.length))).toBe(name);
      expect([...url.searchParams.entries()]).toEqual([['name', name]]);
      expect(url.href).not.toMatch(/46540|1744|private-occurrence|WITHHELD|locality|latitude|longitude/);
      fireEvent.click(link);
      expect(JSON.parse(screen.getByTestId('subject').textContent!)).toEqual({ state: 'subject', name });
    },
  );

  it.each([
    '', 'Cattleya', 'Cattleya sp.', 'Cattleya fixture var. other',
    'Cattleya fixture?lat=1', 'Cattleya fixture#site', '/species/46540', '0,0',
  ])('withholds the dossier action for an unbound subject: %s', (name) => {
    mount(name);
    expect(screen.queryByRole('link', { name: 'Open the species record →' })).toBeNull();
  });

  it('retains the receiving conflict boundary when a public response names another taxon', () => {
    mount('Cattleya fixture-hyphen');
    const url = new URL(screen.getByRole('link', { name: 'Open the species record →' }).getAttribute('href')!, 'https://example.test');
    expect(pageSubject({
      slug: decodeURIComponent(url.pathname.slice('/species/'.length)),
      linkedName: url.searchParams.get('name'), publicName: 'Cattleya other',
    })).toEqual({ state: 'conflict', linkedName: 'Cattleya fixture-hyphen', publicName: 'Cattleya other' });
  });
});
