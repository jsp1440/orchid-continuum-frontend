import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * One shared set of visitor-facing states for a public journey.
 *
 * The six kinds are distinct on purpose and must not be collapsed into each
 * other (see docs/AGENT-OPERATING-MEMORY.md, "Scientific and privacy trust
 * boundaries"): a failed read is not absence, absence is not withholding, and
 * a permission boundary is not an outage. Every kind except `loading` and
 * `present` has to tell the visitor what they can do next, so `actions` is
 * required there by the type.
 *
 * This component is offered to other surfaces, not forced on them. It renders
 * no data of its own: no placeholder records, counts or demonstration content.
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

type Common = { className?: string; testId?: string; children?: ReactNode };
export type JourneyStateProps =
  | (Common & { kind: 'present' })
  | (Common & { kind: 'loading'; detail: string })
  | (Common & {
      kind: 'absent' | 'withheld' | 'permission_required' | 'unavailable';
      /** What is absent, withheld or unreachable, in the visitor's words. */
      detail: string;
      /** At least one thing the visitor can do next. */
      actions: [JourneyAction, ...JourneyAction[]];
    });

export default function JourneyState(props: JourneyStateProps) {
  if (props.kind === 'present') return <>{props.children}</>;
  const actions = props.kind === 'loading' ? [] : props.actions;
  return (
    <div
      role="status"
      aria-busy={props.kind === 'loading' || undefined}
      data-journey-state={props.kind}
      data-testid={props.testId}
      className={`journey-state${props.className ? ` ${props.className}` : ''}`}
    >
      <p className="journey-state-text">
        <strong className="journey-state-heading">{JOURNEY_STATE_HEADING[props.kind]}</strong>
        {' · '}
        <span className="journey-state-detail">{props.detail}</span>
      </p>
      {props.children}
      {actions.length > 0 && (
        <p className="journey-state-actions">
          <span className="journey-state-next">What you can do next: </span>
          {actions.map((action, index) => (
            <span key={action.label}>
              {index > 0 && ' · '}
              {'to' in action ? (
                <Link to={action.to}>{action.label}</Link>
              ) : (
                <button type="button" onClick={action.onClick} disabled={action.disabled}>
                  {action.label}
                </button>
              )}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
