import React, { useState } from 'react';

import PageShell from '@/components/orchid/PageShell';
import SyntheticDemoBanner, {
  DemoCard,
  DemoNotice,
  demoButton,
  demoInput,
} from '@/features/product-demos/SyntheticDemoBanner';
import { assign, checkIn, coverage, unassign, type VolunteerState } from '@/features/product-demos/volunteerOps';
import {
  DEMO_ASSIGNMENTS,
  DEMO_SHIFTS,
  DEMO_SHOW,
  DEMO_VOLUNTEER_ROLES,
  DEMO_VOLUNTEERS,
} from '@/features/product-demos/synthetic';

/**
 * Volunteer Management — show shifts, assignment and check-in, as a
 * synthetic demo. Router-authenticated: a volunteer roster is personal data
 * in real use, so even the demo stays off the public route list.
 */
export default function VolunteerDemo() {
  const [state, setState] = useState<VolunteerState>({ assignments: DEMO_ASSIGNMENTS });
  const [notice, setNotice] = useState<{ tone: 'ok' | 'refused'; text: string } | null>(null);
  const [picks, setPicks] = useState<Record<string, string>>({});

  const run = (result: { ok: boolean; state: VolunteerState; reason?: string }, okText: string) => {
    setState(result.state);
    setNotice(result.ok ? { tone: 'ok', text: okText } : { tone: 'refused', text: result.reason ?? 'Refused.' });
  };

  const cover = coverage(state, DEMO_SHIFTS);
  const openSlots = cover.reduce((sum, c) => sum + c.open, 0);

  return (
    <PageShell
      eyebrow="Volunteer Management · demo"
      title="Staff the show"
      titleAccent="shifts, assignments and check-in."
      intro="Fill shifts within capacity, refuse double-booking, check volunteers in on the day, and see where coverage is short."
      showDemoBanner={false}
    >
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-10">
        <SyntheticDemoBanner product="Volunteer Management" />

        <DemoCard title={DEMO_SHOW.name}>
          <p className="text-sm text-white/70" data-testid="coverage-summary">
            {openSlots === 0 ? 'Every shift is fully staffed.' : `${openSlots} open slot${openSlots === 1 ? '' : 's'} across ${DEMO_SHIFTS.length} shifts.`}
          </p>
        </DemoCard>

        {notice && <DemoNotice tone={notice.tone}>{notice.text}</DemoNotice>}

        <div className="grid gap-4 md:grid-cols-2">
          {DEMO_SHIFTS.map((shift) => {
            const role = DEMO_VOLUNTEER_ROLES.find((r) => r.id === shift.roleId)!;
            const c = cover.find((x) => x.shiftId === shift.id)!;
            const on = state.assignments.filter((a) => a.shiftId === shift.id);
            const pick = picks[shift.id] ?? DEMO_VOLUNTEERS[0];
            return (
              <DemoCard
                key={shift.id}
                title={`${role.name}`}
                aside={<span className={c.open ? 'text-sm text-amber-200' : 'text-sm text-emerald-200'}>{c.filled}/{c.capacity} filled</span>}
              >
                <p className="text-xs text-white/55">{shift.day} {shift.start}–{shift.end} · {c.checkedIn} checked in</p>
                <ul className="mt-3 space-y-2" aria-label={`Assigned to ${shift.id}`}>
                  {on.map((a) => (
                    <li key={a.volunteer} className="flex flex-wrap items-center justify-between gap-2 text-sm text-white/85">
                      <span>{a.volunteer}{a.checkedIn && <span className="ml-2 text-emerald-200">✓ checked in</span>}</span>
                      {!a.checkedIn && (
                        <span className="flex gap-2">
                          <button type="button" className={demoButton} onClick={() => run(checkIn(state, shift.id, a.volunteer), `${a.volunteer} checked in.`)}>Check in</button>
                          <button type="button" className={demoButton} onClick={() => run(unassign(state, shift.id, a.volunteer), `${a.volunteer} removed.`)}>Remove</button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  <select
                    aria-label={`Volunteer for ${shift.id}`}
                    className={`${demoInput} max-w-[12rem]`}
                    value={pick}
                    onChange={(e) => setPicks({ ...picks, [shift.id]: e.target.value })}
                  >
                    {DEMO_VOLUNTEERS.map((v) => <option key={v}>{v}</option>)}
                  </select>
                  <button type="button" className={demoButton} onClick={() => run(assign(state, DEMO_SHIFTS, shift.id, pick), `${pick} assigned.`)}>
                    Assign
                  </button>
                </div>
              </DemoCard>
            );
          })}
        </div>

        <SyntheticDemoBanner product="Volunteer Management" />
      </div>
    </PageShell>
  );
}
