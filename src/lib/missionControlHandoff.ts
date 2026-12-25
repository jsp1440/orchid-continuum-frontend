// Fixed, public cross-origin entry points. The control panel owns OIDC,
// MFA, role checks and sessions; no frontend auth data crosses this link.
export const MISSION_CONTROL_SIGN_IN = 'https://orchid-continuum-control-panel.onrender.com/auth/login';
export const MISSION_CONTROL_DASHBOARD = 'https://orchid-continuum-control-panel.onrender.com/mission-control.html';

type LegacyView = 'intelligence-center' | 'research-operations' | 'taxonomy-releases' | 'taxonomy-operations';

export function legacyMissionControlView(params: URLSearchParams): LegacyView | null {
  const values = params.getAll('view');
  if (values.length !== 1) return null;
  const view = values[0];
  return view === 'intelligence-center' || view === 'research-operations'
    || view === 'taxonomy-releases' || view === 'taxonomy-operations' ? view : null;
}
