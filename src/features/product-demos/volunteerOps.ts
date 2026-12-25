import type { VolunteerShiftFixture } from './synthetic';

/**
 * Volunteer Management demo rules: assign volunteers to shifts within
 * capacity, refuse double-booking across overlapping shifts, check in, and
 * report coverage gaps. Mirrors the shape of the backend volunteer_ops
 * router (roles, shifts, assignments, check-in) without calling it.
 */

export type Assignment = { shiftId: string; volunteer: string; checkedIn: boolean };

export type VolunteerState = { assignments: Assignment[] };

export type VolunteerResult =
  | { ok: true; state: VolunteerState; reason?: undefined }
  | { ok: false; state: VolunteerState; reason: string };

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function overlaps(a: VolunteerShiftFixture, b: VolunteerShiftFixture): boolean {
  return a.day === b.day && minutes(a.start) < minutes(b.end) && minutes(b.start) < minutes(a.end);
}

export function assign(
  state: VolunteerState,
  shifts: VolunteerShiftFixture[],
  shiftId: string,
  volunteer: string,
): VolunteerResult {
  const shift = shifts.find((s) => s.id === shiftId);
  if (!shift) return { ok: false, state, reason: 'No such shift.' };
  const onShift = state.assignments.filter((a) => a.shiftId === shiftId);
  if (onShift.some((a) => a.volunteer === volunteer)) {
    return { ok: false, state, reason: `${volunteer} is already on this shift.` };
  }
  if (onShift.length >= shift.capacity) return { ok: false, state, reason: 'This shift is full.' };
  const clash = state.assignments
    .filter((a) => a.volunteer === volunteer)
    .map((a) => shifts.find((s) => s.id === a.shiftId))
    .find((other) => other && overlaps(other, shift));
  if (clash) {
    return { ok: false, state, reason: `${volunteer} already has an overlapping shift (${clash.day} ${clash.start}–${clash.end}).` };
  }
  return { ok: true, state: { assignments: [...state.assignments, { shiftId, volunteer, checkedIn: false }] } };
}

export function unassign(state: VolunteerState, shiftId: string, volunteer: string): VolunteerResult {
  const target = state.assignments.find((a) => a.shiftId === shiftId && a.volunteer === volunteer);
  if (!target) return { ok: false, state, reason: 'Not assigned.' };
  if (target.checkedIn) return { ok: false, state, reason: 'Already checked in; cannot remove.' };
  return { ok: true, state: { assignments: state.assignments.filter((a) => a !== target) } };
}

export function checkIn(state: VolunteerState, shiftId: string, volunteer: string): VolunteerResult {
  const target = state.assignments.find((a) => a.shiftId === shiftId && a.volunteer === volunteer);
  if (!target) return { ok: false, state, reason: 'Not assigned to this shift.' };
  if (target.checkedIn) return { ok: false, state, reason: 'Already checked in.' };
  return {
    ok: true,
    state: { assignments: state.assignments.map((a) => (a === target ? { ...a, checkedIn: true } : a)) },
  };
}

export type Coverage = { shiftId: string; filled: number; capacity: number; checkedIn: number; open: number };

export function coverage(state: VolunteerState, shifts: VolunteerShiftFixture[]): Coverage[] {
  return shifts.map((s) => {
    const on = state.assignments.filter((a) => a.shiftId === s.id);
    return {
      shiftId: s.id,
      filled: on.length,
      capacity: s.capacity,
      checkedIn: on.filter((a) => a.checkedIn).length,
      open: Math.max(0, s.capacity - on.length),
    };
  });
}
