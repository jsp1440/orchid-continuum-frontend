import React, { useMemo, useState } from 'react';

import PageShell from '@/components/orchid/PageShell';
import SyntheticDemoBanner, {
  DemoCard,
  DemoNotice,
  demoButton,
  demoInput,
} from '@/features/product-demos/SyntheticDemoBanner';
import { renew, roster, rosterCsv, type CrmState, type RosterQuery } from '@/features/product-demos/societyCrm';
import {
  DEMO_MEMBERS,
  DEMO_OPERATOR_ROLES,
  DEMO_SOCIETIES,
  DEMO_TODAY,
  type MembershipLevel,
  type MembershipStatus,
} from '@/features/product-demos/synthetic';

const LEVELS: Array<MembershipLevel | 'all'> = ['all', 'individual', 'household', 'student', 'life'];
const STATUSES: Array<MembershipStatus | 'all'> = ['all', 'active', 'grace', 'lapsed'];

/**
 * Society CRM — multi-society membership administration, as a synthetic demo.
 *
 * Mounted behind sign-in (router-authenticated), never on the public route
 * list, even though every record is synthetic: it is the shape of a member
 * roster, and the real one will hold personal data. Backend lineage: #1651
 * epic, #1653 tenant isolation; frontend lineage #871.
 */
export default function SocietyCrmDemo() {
  const [state, setState] = useState<CrmState>({ members: DEMO_MEMBERS, ledger: [], audit: [] });
  const [societyId, setSocietyId] = useState(DEMO_SOCIETIES[0].id);
  const [query, setQuery] = useState<RosterQuery>({ search: '', level: 'all', status: 'all' });
  const [notice, setNotice] = useState<{ tone: 'ok' | 'refused'; text: string } | null>(null);

  const view = useMemo(
    () => roster(state, DEMO_OPERATOR_ROLES, societyId, query, DEMO_TODAY),
    [state, societyId, query],
  );
  const society = DEMO_SOCIETIES.find((s) => s.id === societyId)!;

  const exportCsv = () => {
    if (!view.ok) return;
    const url = URL.createObjectURL(new Blob([rosterCsv(view.rows)], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${society.id}-synthetic-roster.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PageShell
      eyebrow="Society CRM · demo"
      title="Run a society's membership"
      titleAccent="one tenant at a time."
      intro="Search a roster, see who is active, in grace or lapsed, record a renewal paid offline, and keep an audit trail. Staff of one society cannot read another's roster."
      showDemoBanner={false}
    >
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-10">
        <SyntheticDemoBanner product="Society CRM" />

        <DemoCard
          title={society.name}
          aside={
            <select
              aria-label="Society"
              className={`${demoInput} max-w-xs`}
              value={societyId}
              onChange={(e) => { setSocietyId(e.target.value); setNotice(null); }}
            >
              {DEMO_SOCIETIES.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({DEMO_OPERATOR_ROLES[s.id]})</option>
              ))}
            </select>
          }
        >
          <p className="text-sm text-white/60">Demo date {DEMO_TODAY}. Your demo role here: <strong>{DEMO_OPERATOR_ROLES[societyId]}</strong>.</p>
        </DemoCard>

        {notice && <DemoNotice tone={notice.tone}>{notice.text}</DemoNotice>}

        {!view.ok ? (
          <DemoNotice tone="refused">{view.reason}</DemoNotice>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <DemoCard
                title="Roster"
                aside={<button type="button" className={demoButton} onClick={exportCsv}>Export CSV</button>}
              >
                <div className="mb-3 grid gap-2 sm:grid-cols-3">
                  <input
                    aria-label="Search members"
                    className={demoInput}
                    placeholder="Search handle"
                    value={query.search}
                    onChange={(e) => setQuery({ ...query, search: e.target.value })}
                  />
                  <select aria-label="Level" className={demoInput} value={query.level} onChange={(e) => setQuery({ ...query, level: e.target.value as RosterQuery['level'] })}>
                    {LEVELS.map((l) => <option key={l} value={l}>{l === 'all' ? 'All levels' : l}</option>)}
                  </select>
                  <select aria-label="Status" className={demoInput} value={query.status} onChange={(e) => setQuery({ ...query, status: e.target.value as RosterQuery['status'] })}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s === 'all' ? 'All statuses' : s}</option>)}
                  </select>
                </div>
                <ul className="divide-y divide-white/10" aria-label="Members">
                  {view.rows.map((m) => (
                    <li key={m.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between" data-testid={`member-${m.id}`}>
                      <div>
                        <div className="text-sm text-white">{m.handle}</div>
                        <div className="text-xs text-white/55">
                          {m.level} · <span className={m.status === 'active' ? 'text-emerald-200' : m.status === 'grace' ? 'text-amber-200' : 'text-rose-200'}>{m.status}</span>
                          {m.level !== 'life' && <> · expires {m.expires}</>}
                        </div>
                      </div>
                      {m.level !== 'life' && (
                        <button
                          type="button"
                          className={demoButton}
                          onClick={() => {
                            const result = renew(state, DEMO_OPERATOR_ROLES, societyId, m.id, DEMO_TODAY);
                            setState(result.state);
                            setNotice(result.ok ? { tone: 'ok', text: `${m.handle} renewed (offline payment recorded; synthetic, nothing charged).` } : { tone: 'refused', text: result.reason });
                          }}
                        >
                          Record renewal
                        </button>
                      )}
                    </li>
                  ))}
                  {view.rows.length === 0 && <li className="py-3 text-sm text-white/55">No members match.</li>}
                </ul>
              </DemoCard>
            </div>
            <DemoCard title="Audit trail">
              {state.audit.filter((a) => a.societyId === societyId).length === 0 ? (
                <p className="text-sm text-white/55">No changes yet in this session.</p>
              ) : (
                <ol className="space-y-2 text-sm text-white/80" aria-label="Audit trail">
                  {state.audit.filter((a) => a.societyId === societyId).map((a, i) => (
                    <li key={i}>{a.memberId}: {a.action}</li>
                  ))}
                </ol>
              )}
              <p className="mt-3 text-xs text-white/50">
                Ledger lines this session: {state.ledger.filter((l) => l.societyId === societyId).length}. Each is an
                offline-payment note; no payment provider is connected.
              </p>
            </DemoCard>
          </div>
        )}

        <SyntheticDemoBanner product="Society CRM" />
      </div>
    </PageShell>
  );
}
