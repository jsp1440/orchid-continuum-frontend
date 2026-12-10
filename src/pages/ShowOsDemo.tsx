import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Lock, Unlock } from 'lucide-react';

import PageShell from '@/components/orchid/PageShell';
import SyntheticDemoBanner, {
  DemoCard,
  DemoNotice,
  demoButton,
  demoInput,
} from '@/features/product-demos/SyntheticDemoBanner';
import {
  benchSheetCsv,
  classSummary,
  registerEntry,
  setJudgingLock,
  statusCounts,
  transitionEntry,
  type ShowState,
} from '@/features/product-demos/showOps';
import {
  DEMO_CLASSES,
  DEMO_ENTRIES,
  DEMO_EXHIBITORS,
  DEMO_SHOW,
  type EntryStatus,
} from '@/features/product-demos/synthetic';

const STATUS_LABEL: Record<EntryStatus, string> = {
  registered: 'Registered',
  checked_in: 'Checked in',
  staged: 'On the bench',
  withdrawn: 'Withdrawn',
};

const NEXT_ACTION: Partial<Record<EntryStatus, { to: EntryStatus; label: string }>> = {
  registered: { to: 'checked_in', label: 'Check in' },
  checked_in: { to: 'staged', label: 'Stage + tag' },
};

/**
 * Calyx ShowOS — orchid show operations, as a synthetic demo.
 *
 * The backend show stack (shows, entries, show-day QR tags, judging lock,
 * class results; backend #473) exists behind owner/API-key authentication.
 * This page demonstrates the operator journey on invented data entirely in the
 * browser: no request leaves the page.
 */
export default function ShowOsDemo() {
  const [state, setState] = useState<ShowState>({
    entries: DEMO_ENTRIES,
    judgingLocked: DEMO_SHOW.judgingLocked,
  });
  const [notice, setNotice] = useState<{ tone: 'ok' | 'refused'; text: string } | null>(null);
  const [classFilter, setClassFilter] = useState('all');
  const [draft, setDraft] = useState({ exhibitor: DEMO_EXHIBITORS[0], labelText: '', classCode: DEMO_CLASSES[0].code });

  const counts = useMemo(() => statusCounts(state.entries), [state.entries]);
  const summary = useMemo(() => classSummary(state.entries, DEMO_CLASSES), [state.entries]);
  const visible = state.entries.filter((e) => classFilter === 'all' || e.classCode === classFilter);

  const apply = (result: ReturnType<typeof transitionEntry>, okText: string) => {
    setState(result.state);
    setNotice(result.ok ? { tone: 'ok', text: okText } : { tone: 'refused', text: result.reason });
  };

  const exportBench = () => {
    const csv = benchSheetCsv(state.entries);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'synthetic-bench-sheet.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PageShell
      eyebrow="Calyx ShowOS · demo"
      title="Run an orchid show"
      titleAccent="from entry desk to judging floor."
      intro="Register entries, check plants in, stage them on the bench with a tag code, and freeze the desk when judging starts. Everything below is synthetic and stays in this browser tab."
      showDemoBanner={false}
    >
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-10">
        <SyntheticDemoBanner product="Calyx ShowOS" />

        <DemoCard
          title={DEMO_SHOW.name}
          aside={
            <button
              type="button"
              className={demoButton}
              onClick={() => {
                setState(setJudgingLock(state, !state.judgingLocked));
                setNotice({
                  tone: 'ok',
                  text: state.judgingLocked ? 'Judging unlocked: the entry desk is open.' : 'Judging locked: the entry desk is frozen.',
                });
              }}
            >
              {state.judgingLocked ? (
                <span className="inline-flex items-center gap-2"><Unlock className="h-4 w-4" /> Unlock judging</span>
              ) : (
                <span className="inline-flex items-center gap-2"><Lock className="h-4 w-4" /> Lock judging</span>
              )}
            </button>
          }
        >
          <p className="text-sm text-white/65">
            {DEMO_SHOW.venue} · {DEMO_SHOW.dates} ·{' '}
            <strong data-testid="judging-lock-state" className={state.judgingLocked ? 'text-rose-200' : 'text-emerald-200'}>
              {state.judgingLocked ? 'Judging locked' : 'Entry desk open'}
            </strong>
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(Object.keys(STATUS_LABEL) as EntryStatus[]).map((status) => (
              <div key={status} className="rounded-xl border border-white/10 bg-black/20 p-3">
                <dt className="text-[11px] uppercase tracking-[0.18em] text-white/50">{STATUS_LABEL[status]}</dt>
                <dd className="mt-1 text-2xl text-white" data-testid={`count-${status}`}>{counts[status]}</dd>
              </div>
            ))}
          </dl>
        </DemoCard>

        {notice && <DemoNotice tone={notice.tone}>{notice.text}</DemoNotice>}

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <DemoCard
              title="Entry desk"
              aside={
                <label className="text-sm text-white/70">
                  <span className="sr-only">Filter by class</span>
                  <select
                    aria-label="Filter by class"
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className={demoInput}
                  >
                    <option value="all">All classes</option>
                    {DEMO_CLASSES.map((c) => (
                      <option key={c.code} value={c.code}>{c.code} · {c.name}</option>
                    ))}
                  </select>
                </label>
              }
            >
              <ul className="divide-y divide-white/10" aria-label="Show entries">
                {visible.map((e) => {
                  const action = NEXT_ACTION[e.status];
                  return (
                    <li key={e.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between" data-testid={`entry-${e.id}`}>
                      <div className="min-w-0">
                        <div className="text-sm text-white">
                          <span className="font-mono text-white/60">{e.id}</span> · {e.labelText}
                        </div>
                        <div className="text-xs text-white/55">
                          {e.classCode} · {e.exhibitor} · {STATUS_LABEL[e.status]}
                          {e.tagCode && <> · tag <span className="font-mono text-emerald-200">{e.tagCode}</span></>}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {action && (
                          <button
                            type="button"
                            className={demoButton}
                            onClick={() => apply(transitionEntry(state, e.id, action.to), `${e.id}: ${STATUS_LABEL[action.to]}.`)}
                          >
                            {action.label}
                          </button>
                        )}
                        {(e.status === 'registered' || e.status === 'checked_in') && (
                          <button
                            type="button"
                            className={demoButton}
                            onClick={() => apply(transitionEntry(state, e.id, 'withdrawn'), `${e.id} withdrawn.`)}
                          >
                            Withdraw
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-xs text-white/50">
                Label text is shown as the exhibitor wrote it. Resolving it to an accepted name is a separate,
                reviewed step that this demo does not perform.
              </p>
            </DemoCard>
          </div>

          <div className="space-y-6">
            <DemoCard title="New entry">
              <form
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  const result = registerEntry(state, draft, DEMO_CLASSES);
                  apply(result, 'Entry registered.');
                  if (result.ok) setDraft({ ...draft, labelText: '' });
                }}
              >
                <label className="block text-sm text-white/70">
                  Exhibitor
                  <select className={demoInput} value={draft.exhibitor} onChange={(e) => setDraft({ ...draft, exhibitor: e.target.value })}>
                    {DEMO_EXHIBITORS.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </label>
                <label className="block text-sm text-white/70">
                  Label text as entered
                  <input
                    className={demoInput}
                    value={draft.labelText}
                    onChange={(e) => setDraft({ ...draft, labelText: e.target.value })}
                    placeholder="e.g. Cattleya sp."
                  />
                </label>
                <label className="block text-sm text-white/70">
                  Class
                  <select className={demoInput} value={draft.classCode} onChange={(e) => setDraft({ ...draft, classCode: e.target.value })}>
                    {DEMO_CLASSES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
                  </select>
                </label>
                <button type="submit" className={demoButton}>Register entry</button>
              </form>
            </DemoCard>

            <DemoCard title="Classes">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-[0.15em] text-white/50">
                  <tr><th className="py-1">Class</th><th>Entries</th><th>Benched</th></tr>
                </thead>
                <tbody>
                  {summary.map((c) => (
                    <tr key={c.code} className="border-t border-white/10 text-white/80">
                      <td className="py-2">{c.code}</td><td>{c.total}</td><td>{c.staged}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button type="button" className={`${demoButton} mt-4`} onClick={exportBench}>
                <span className="inline-flex items-center gap-2"><Download className="h-4 w-4" /> Bench sheet (CSV)</span>
              </button>
              <p className="mt-2 text-xs text-white/50">The bench sheet lists tag, class and label only — no exhibitor — so judging stays blind.</p>
            </DemoCard>

            <DemoCard title="Next on show day">
              <ul className="space-y-2 text-sm">
                <li><Link className="text-emerald-200 underline" to="/demo/judge">Calyx Judge: blind scorecards →</Link></li>
                <li><Link className="text-emerald-200 underline" to="/demo/volunteers">Volunteer shifts and check-in →</Link></li>
              </ul>
            </DemoCard>
          </div>
        </div>

        <SyntheticDemoBanner product="Calyx ShowOS" />
      </div>
    </PageShell>
  );
}
