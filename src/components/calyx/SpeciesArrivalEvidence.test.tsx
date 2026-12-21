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

const show = () =>
  render(
    <MemoryRouter>
      <SpeciesArrivalEvidence taxon="Phalaenopsis amabilis" />
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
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
