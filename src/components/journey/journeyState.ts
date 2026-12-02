/**
 * The non-component half of the shared journey states (kinds, headings and the
 * failure mapping), kept out of `JourneyState.tsx` so that module exports only
 * a component and Fast Refresh keeps working for it.
 * See `JourneyState.tsx` for what each kind means and why none is collapsed.
 */
export type JourneyStateKind =
  | 'loading'
  | 'present'
  | 'absent'
  | 'withheld'
  | 'permission_required'
  | 'unavailable';

export type JourneyAction =
  | { label: string; to: string }
  | { label: string; onClick: () => void; disabled?: boolean };

export const JOURNEY_STATE_HEADING: Record<Exclude<JourneyStateKind, 'present'>, string> = {
  loading: 'Loading',
  absent: 'Not recorded',
  withheld: 'Withheld',
  permission_required: 'Permission required',
  unavailable: 'Unavailable',
};

/**
 * What a failed read means for the visitor. Only an explicit authentication or
 * authorisation answer is a permission boundary. Every other failure is an
 * unavailable service: in particular a 404 or an empty body from a failed
 * request is never reported as "no evidence recorded".
 */
export function journeyStateForFailure(status: number | null | undefined): 'permission_required' | 'unavailable' {
  return status === 401 || status === 403 ? 'permission_required' : 'unavailable';
}
