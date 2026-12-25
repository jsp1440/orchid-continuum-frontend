import type { MembershipLevel, MembershipStatus, SyntheticMember } from './synthetic';

/**
 * Society CRM demo rules: tenant-scoped roster, membership status, renewal
 * with an offline-payment ledger line, and an audit trail.
 *
 * Tenant isolation is the property the backend CRM (#1651/#1653) is built
 * around and the one the demo must not fake: every read and write takes the
 * society explicitly, and an operator without a staff role in that society is
 * refused, not shown an empty list.
 */

export type Role = 'staff' | 'member';

export type LedgerLine = {
  societyId: string;
  memberId: string;
  kind: 'offline_payment_recorded';
  amountLabel: string;
  note: string;
};

export type AuditLine = { societyId: string; memberId: string; action: string };

export type CrmState = { members: SyntheticMember[]; ledger: LedgerLine[]; audit: AuditLine[] };

export type CrmResult =
  | { ok: true; state: CrmState; reason?: undefined }
  | { ok: false; state: CrmState; reason: string };

export const GRACE_DAYS = 30;

const DAY_MS = 86_400_000;

function parseDay(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function formatDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function membershipStatus(member: Pick<SyntheticMember, 'expires' | 'level'>, today: string): MembershipStatus {
  if (member.level === 'life') return 'active';
  const diff = parseDay(member.expires) - parseDay(today);
  if (diff >= 0) return 'active';
  if (-diff <= GRACE_DAYS * DAY_MS) return 'grace';
  return 'lapsed';
}

export function requireStaff(roles: Record<string, Role>, societyId: string): string | null {
  return roles[societyId] === 'staff'
    ? null
    : 'You are not staff of this society. Its roster is not shown to you.';
}

export type RosterQuery = { search: string; level: MembershipLevel | 'all'; status: MembershipStatus | 'all' };

export function roster(
  state: CrmState,
  roles: Record<string, Role>,
  societyId: string,
  query: RosterQuery,
  today: string,
):
  | { ok: true; rows: Array<SyntheticMember & { status: MembershipStatus }>; reason?: undefined }
  | { ok: false; rows?: undefined; reason: string } {
  const refused = requireStaff(roles, societyId);
  if (refused) return { ok: false, reason: refused };
  const needle = query.search.trim().toLowerCase();
  const rows = state.members
    .filter((m) => m.societyId === societyId)
    .map((m) => ({ ...m, status: membershipStatus(m, today) }))
    .filter((m) => (query.level === 'all' ? true : m.level === query.level))
    .filter((m) => (query.status === 'all' ? true : m.status === query.status))
    .filter((m) => (needle ? m.handle.toLowerCase().includes(needle) : true));
  return { ok: true, rows };
}

/**
 * Renew one year from the later of today and the current expiry, and record
 * an offline payment line. The ledger line says what it is: a note that staff
 * recorded a payment received outside the system. No money moves.
 */
export function renew(
  state: CrmState,
  roles: Record<string, Role>,
  societyId: string,
  memberId: string,
  today: string,
): CrmResult {
  const refused = requireStaff(roles, societyId);
  if (refused) return { ok: false, state, reason: refused };
  const target = state.members.find((m) => m.id === memberId);
  if (!target || target.societyId !== societyId) {
    return { ok: false, state, reason: 'No such member in this society.' };
  }
  if (target.level === 'life') return { ok: false, state, reason: 'Life memberships do not renew.' };
  const from = Math.max(parseDay(target.expires), parseDay(today));
  const next = new Date(from);
  next.setUTCFullYear(next.getUTCFullYear() + 1);
  const expires = formatDay(next.getTime());
  return {
    ok: true,
    state: {
      members: state.members.map((m) => (m.id === memberId ? { ...m, expires } : m)),
      ledger: [
        ...state.ledger,
        {
          societyId,
          memberId,
          kind: 'offline_payment_recorded',
          amountLabel: 'demo dues',
          note: 'Synthetic: no payment was taken or processed.',
        },
      ],
      audit: [...state.audit, { societyId, memberId, action: `renewed to ${expires}` }],
    },
  };
}

export function rosterCsv(rows: Array<SyntheticMember & { status: MembershipStatus }>): string {
  return ['member_handle,level,status,expires', ...rows.map((r) => [r.handle, r.level, r.status, r.expires].join(','))].join('\n');
}
