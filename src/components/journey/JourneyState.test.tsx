// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import JourneyState from './JourneyState';
import { JOURNEY_STATE_HEADING, journeyStateForFailure } from './journeyStates';

afterEach(cleanup);

describe('JourneyState', () => {
  it('gives absent, withheld, permission-required and unavailable distinct headings and a next step', () => {
    expect(new Set(Object.values(JOURNEY_STATE_HEADING)).size).toBe(5);
    for (const kind of ['absent', 'withheld', 'permission_required', 'unavailable'] as const) {
      const { unmount } = render(<MemoryRouter><JourneyState kind={kind} detail={`detail for ${kind}`}
        actions={[{ label: 'Search species', to: '/species' }]} /></MemoryRouter>);
      const status = screen.getByRole('status');
      expect(status.getAttribute('data-journey-state')).toBe(kind);
      expect(status.textContent).toContain(JOURNEY_STATE_HEADING[kind]);
      expect(status.textContent).toContain(`detail for ${kind}`);
      expect(screen.getByRole('link', { name: 'Search species' }).getAttribute('href')).toBe('/species');
      unmount();
    }
  });
  it('marks loading busy and offers no action it cannot honour', () => {
    render(<MemoryRouter><JourneyState kind="loading" detail="Reading the record…" /></MemoryRouter>);
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('renders present content untouched and runs button actions', () => {
    const retry = vi.fn();
    render(<MemoryRouter>
      <JourneyState kind="present"><p>Recorded content</p></JourneyState>
      <JourneyState kind="unavailable" detail="The service did not answer." actions={[{ label: 'Try again', onClick: retry }]} />
    </MemoryRouter>);
    expect(screen.getByText('Recorded content')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
  it('treats only an authentication or authorisation answer as a permission boundary', () => {
    expect(journeyStateForFailure(401)).toBe('permission_required');
    expect(journeyStateForFailure(403)).toBe('permission_required');
    for (const status of [0, 404, 409, 500, 502, 503, null, undefined]) expect(journeyStateForFailure(status)).toBe('unavailable');
  });
});
