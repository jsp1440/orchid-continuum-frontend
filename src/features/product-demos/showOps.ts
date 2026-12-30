import type { EntryStatus, ShowClass, ShowEntry } from './synthetic';
import { SYNTHETIC_MARKER } from './synthetic';

/**
 * ShowOS demo rules: entry desk, bench staging, judging lock and a
 * privacy-safe export. Pure functions over in-memory state; nothing persists.
 *
 * The lock rule mirrors the backend show-day contract (judging lock freezes
 * show-scoped writes, backend #1695): once judging is locked, the entry desk
 * refuses every change rather than silently applying it.
 */

export type ShowState = { entries: ShowEntry[]; judgingLocked: boolean };

export type ShowResult =
  | { ok: true; state: ShowState; reason?: undefined }
  | { ok: false; state: ShowState; reason: string };

/** Forward-only transitions. Withdrawal is allowed from any non-staged state. */
const NEXT: Record<EntryStatus, EntryStatus[]> = {
  registered: ['checked_in', 'withdrawn'],
  checked_in: ['staged', 'withdrawn'],
  staged: [],
  withdrawn: [],
};

export function canTransition(from: EntryStatus, to: EntryStatus): boolean {
  return NEXT[from].includes(to);
}

/** Deterministic bench tag: class code plus the next sequence within that class. */
export function nextTagCode(entries: ShowEntry[], classCode: string): string {
  const used = entries
    .filter((e) => e.tagCode && e.classCode === classCode)
    .map((e) => Number(e.tagCode!.split('-').pop()))
    .filter(Number.isFinite);
  const next = (used.length ? Math.max(...used) : 0) + 1;
  return `T-${classCode}-${String(next).padStart(3, '0')}`;
}

function refuse(state: ShowState, reason: string): ShowResult {
  return { ok: false, state, reason };
}

export function transitionEntry(state: ShowState, entryId: string, to: EntryStatus): ShowResult {
  if (state.judgingLocked) return refuse(state, 'Judging is locked: the entry desk is frozen.');
  const target = state.entries.find((e) => e.id === entryId);
  if (!target) return refuse(state, `No entry ${entryId}.`);
  if (!canTransition(target.status, to)) {
    return refuse(state, `${entryId} cannot move from ${target.status} to ${to}.`);
  }
  const tagCode = to === 'staged' ? nextTagCode(state.entries, target.classCode) : target.tagCode;
  return {
    ok: true,
    state: {
      ...state,
      entries: state.entries.map((e) => (e.id === entryId ? { ...e, status: to, tagCode } : e)),
    },
  };
}

export type NewEntryInput = { exhibitor: string; labelText: string; classCode: string };

export function registerEntry(state: ShowState, input: NewEntryInput, classes: ShowClass[]): ShowResult {
  if (state.judgingLocked) return refuse(state, 'Judging is locked: the entry desk is frozen.');
  const labelText = input.labelText.trim();
  if (!labelText) return refuse(state, 'Enter the label text as written on the entry card.');
  if (!input.exhibitor) return refuse(state, 'Choose an exhibitor.');
  if (!classes.some((c) => c.code === input.classCode)) return refuse(state, 'Choose a show class.');
  const highest = state.entries.reduce((max, e) => Math.max(max, Number(e.id.slice(2)) || 0), 0);
  const created: ShowEntry = {
    id: `E-${String(highest + 1).padStart(3, '0')}`,
    exhibitor: input.exhibitor,
    labelText,
    classCode: input.classCode,
    status: 'registered',
    tagCode: null,
    source: SYNTHETIC_MARKER,
  };
  return { ok: true, state: { ...state, entries: [...state.entries, created] } };
}

export function setJudgingLock(state: ShowState, locked: boolean): ShowState {
  return { ...state, judgingLocked: locked };
}

export type ClassSummary = { code: string; name: string; total: number; staged: number; pending: number };

export function classSummary(entries: ShowEntry[], classes: ShowClass[]): ClassSummary[] {
  return classes.map((c) => {
    const inClass = entries.filter((e) => e.classCode === c.code && e.status !== 'withdrawn');
    const staged = inClass.filter((e) => e.status === 'staged').length;
    return { code: c.code, name: c.name, total: inClass.length, staged, pending: inClass.length - staged };
  });
}

export function statusCounts(entries: ShowEntry[]): Record<EntryStatus, number> {
  const counts: Record<EntryStatus, number> = { registered: 0, checked_in: 0, staged: 0, withdrawn: 0 };
  for (const e of entries) counts[e.status] += 1;
  return counts;
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * Bench export for the judging floor. Deliberately leaves the exhibitor out:
 * the judging floor works from tag codes, and a sheet that names exhibitors
 * defeats blind judging.
 */
export function benchSheetCsv(entries: ShowEntry[]): string {
  const rows = entries
    .filter((e) => e.status === 'staged')
    .map((e) => [e.tagCode ?? '', e.classCode, e.labelText].map(csvCell).join(','));
  return ['tag_code,class_code,label_text_as_entered', ...rows].join('\n');
}
