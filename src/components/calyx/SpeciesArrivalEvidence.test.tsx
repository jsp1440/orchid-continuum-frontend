// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const resolveOutcome = vi.fn();
vi.mock('@/lib/speciesDossier', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/speciesDossier')>();
  return { ...actual, resolveDossierForSubjectOutcome: (...args: unknown[]) => resolveOutcome(...args) };
});

import SpeciesArrivalEvidence from '@/components/calyx/SpeciesArrivalEvidence';
import { recordOpenedDossier } from '@/lib/openedDossierRecord';

const show = () =>
  render(
    <MemoryRouter>
      <SpeciesArrivalEvidence taxon="Phalaenopsis amabilis" />
    </MemoryRouter>,
  );

const candidate = (taxon_id: string) => ({ taxon_id, accepted_name: 'Phalaenopsis amabilis', match_state: 'accepted_name' });
const ambiguous = { resolution: { state: 'ambiguous', subjectName: 'Phalaenopsis amabilis', candidates: [candidate('101'), candidate('102')] } };
const resolved = (taxon_id: string) => ({
  resolution: { state: 'resolved', via: 'route_id', dossier: { identity: { taxon_id, accepted_name: 'Phalaenopsis amabilis' } } },
});
const routesRead = () => resolveOutcome.mock.calls.map((call) => call[0]);

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  resolveOutcome.mockReset();
});

describe('SpeciesArrivalEvidence', () => {
  it('reads by exact name and says no model was asked', async () => {
    resolveOutcome.mockResolvedValue({ resolution: { state: 'unconfirmed' } });
    show();
    expect(screen.getByTestId('calyx-species-evidence-no-model').textContent).toMatch(/No language model was asked/);
    await screen.findByTestId('calyx-species-evidence-unconfirmed');
    expect(resolveOutcome.mock.calls[0].slice(0, 2)).toEqual(['Phalaenopsis amabilis', 'Phalaenopsis amabilis']);
    expect(screen.queryByTestId('manifest-source')).toBeNull();
  });

  it('withholds evidence when the name is ambiguous', async () => {
    resolveOutcome.mockResolvedValue({ resolution: { state: 'ambiguous', subjectName: 'x', candidates: [] } });
    show();
    await screen.findByTestId('calyx-species-evidence-ambiguous');
    expect(screen.queryByTestId('calyx-species-evidence-dossier-link')).toBeNull();
  });

  it('uses the record the visitor opened only after the name proves ambiguous, and says so', async () => {
    recordOpenedDossier({ taxon_id: '102', accepted_name: 'Phalaenopsis amabilis' });
    resolveOutcome.mockResolvedValueOnce(ambiguous).mockResolvedValueOnce(resolved('102'));
    show();
    expect((await screen.findByTestId('calyx-species-evidence-opened-record')).textContent).toContain('canonical taxon 102');
    expect(routesRead()).toEqual(['Phalaenopsis amabilis', '102']);
  });

  it.each([
    ['permission_required', 401, 'calyx-species-evidence-permission'],
    ['unavailable', 503, 'calyx-species-evidence-unavailable'],
  ])('says %s when the opened record answers so, never ambiguity, and offers the other record', async (state, status, testId) => {
    recordOpenedDossier({ taxon_id: '102', accepted_name: 'Phalaenopsis amabilis' });
    resolveOutcome.mockResolvedValueOnce(ambiguous).mockResolvedValueOnce({ resolution: { state, status } });
    show();
    await screen.findByTestId(testId);
    expect(screen.queryByTestId('calyx-species-evidence-ambiguous')).toBeNull();
    expect(screen.getByRole('link', { name: 'Choose on the Species Dossier' })).toBeTruthy();
  });

  it('never lets an opened record override a name the resolver settles itself', async () => {
    recordOpenedDossier({ taxon_id: '102', accepted_name: 'Phalaenopsis amabilis' });
    resolveOutcome.mockResolvedValue(resolved('101'));
    show();
    expect((await screen.findByTestId('calyx-species-evidence-dossier-link')).getAttribute('href')).toMatch(/dossierCandidate=101$/);
    expect(routesRead()).toEqual(['Phalaenopsis amabilis']);
    expect(screen.queryByTestId('calyx-species-evidence-opened-record')).toBeNull();
  });

  it('ignores an opened record the resolver does not list, and one that is not this species', async () => {
    recordOpenedDossier({ taxon_id: '999', accepted_name: 'Phalaenopsis amabilis' });
    resolveOutcome.mockResolvedValue(ambiguous);
    show();
    await screen.findByTestId('calyx-species-evidence-ambiguous');
    expect(routesRead()).toEqual(['Phalaenopsis amabilis']);
    cleanup();
    resolveOutcome.mockReset();
    recordOpenedDossier({ taxon_id: '102', accepted_name: 'Phalaenopsis amabilis' });
    resolveOutcome.mockResolvedValueOnce(ambiguous).mockResolvedValueOnce({ resolution: { state: 'unconfirmed' } });
    show();
    await screen.findByTestId('calyx-species-evidence-ambiguous');
    expect(routesRead()).toEqual(['Phalaenopsis amabilis', '102']);
  });

  it('never reads a failure as absence, and can retry', async () => {
    resolveOutcome.mockRejectedValueOnce(new Error('network'));
    resolveOutcome.mockResolvedValueOnce({ resolution: { state: 'permission_required', status: 401 } });
    show();
    await screen.findByTestId('calyx-species-evidence-unavailable');
    expect(screen.queryByTestId('calyx-species-evidence-unconfirmed')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByTestId('calyx-species-evidence-permission');
    await waitFor(() => expect(resolveOutcome).toHaveBeenCalledTimes(2));
  });
});
