import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { benchSheetCsv, classSummary, registerEntry, setJudgingLock, transitionEntry, type ShowState } from './showOps';
import { panelView, recordDecision, saveDraft, submitCard, type PanelState } from './judgePanel';
import { membershipStatus, renew, roster, type CrmState } from './societyCrm';
import { assign, checkIn, coverage, unassign } from './volunteerOps';
import * as fixtures from './synthetic';
import {
  DEMO_ASSIGNMENTS,
  DEMO_CLASSES,
  DEMO_ENTRIES,
  DEMO_MEMBERS,
  DEMO_OPERATOR_ROLES,
  DEMO_SHIFTS,
  DEMO_SUBMITTED_SCORES,
  DEMO_TODAY,
} from './synthetic';

const show = (): ShowState => ({ entries: DEMO_ENTRIES, judgingLocked: false });

describe('ShowOS demo rules', () => {
  it('moves an entry forward and tags it when staged', () => {
    const checked = transitionEntry(show(), 'E-005', 'checked_in');
    expect(checked.ok).toBe(true);
    const staged = transitionEntry(checked.state, 'E-005', 'staged');
    expect(staged.ok).toBe(true);
    // P01 already has T-P01-001, so the next tag in that class is 002.
    expect(staged.state.entries.find((e) => e.id === 'E-005')?.tagCode).toBe('T-P01-002');
  });

  it('refuses skipping a step and moving backwards', () => {
    expect(transitionEntry(show(), 'E-005', 'staged').ok).toBe(false);
    expect(transitionEntry(show(), 'E-001', 'registered').ok).toBe(false);
  });

  it('freezes every desk write while judging is locked', () => {
    const locked = setJudgingLock(show(), true);
    const move = transitionEntry(locked, 'E-005', 'checked_in');
    expect(move.ok).toBe(false);
    expect(move.state).toBe(locked);
    const add = registerEntry(locked, { exhibitor: 'Exhibitor EX-01', labelText: 'X', classCode: 'C01' }, DEMO_CLASSES);
    expect(add.ok).toBe(false);
  });

  it('registers an entry with the next id and refuses an empty label', () => {
    const added = registerEntry(show(), { exhibitor: 'Exhibitor EX-02', labelText: '  Laelia sp. ', classCode: 'C01' }, DEMO_CLASSES);
    expect(added.ok).toBe(true);
    const created = added.state.entries.at(-1)!;
    expect(created).toMatchObject({ id: 'E-010', labelText: 'Laelia sp.', status: 'registered', tagCode: null });
    expect(registerEntry(show(), { exhibitor: 'Exhibitor EX-02', labelText: ' ', classCode: 'C01' }, DEMO_CLASSES).ok).toBe(false);
    expect(registerEntry(show(), { exhibitor: 'Exhibitor EX-02', labelText: 'x', classCode: 'ZZ' }, DEMO_CLASSES).ok).toBe(false);
  });

  it('keeps withdrawn entries out of class counts', () => {
    const m01 = classSummary(DEMO_ENTRIES, DEMO_CLASSES).find((c) => c.code === 'M01')!;
    expect(m01.total).toBe(1);
  });

  it('exports a bench sheet without exhibitors', () => {
    const csv = benchSheetCsv(DEMO_ENTRIES);
    expect(csv.split('\n')[0]).toBe('tag_code,class_code,label_text_as_entered');
    expect(csv).not.toMatch(/Exhibitor/);
    expect(csv.split('\n')).toHaveLength(1 + DEMO_ENTRIES.filter((e) => e.status === 'staged').length);
  });
});

const panel = (): PanelState => ({
  cards: DEMO_SUBMITTED_SCORES.map((s) => ({ ...s, points: { ...s.points }, submitted: true })),
  decisions: [],
});

const FULL = { Form: 27, Color: 13, 'Substance/Texture': 13, Size: 8, Floriferousness: 12, 'Stem and Presentation': 12 };

describe('Judge demo rules', () => {
  it('shows no total and refuses a decision from a partial panel', () => {
    const view = panelView(panel(), 'Plant 7Q');
    expect(view).toMatchObject({ submitted: 2, required: 3, meanTotal: null, indicativeBand: null });
    expect(recordDecision(panel(), 'Plant 7Q', 'AM (demo)').ok).toBe(false);
  });

  it('refuses submitting an incomplete card', () => {
    const drafted = saveDraft(panel(), 'J-A', 'Plant 7Q', { Form: 20 });
    expect(drafted.ok).toBe(true);
    const submitted = submitCard(drafted.state, 'J-A', 'Plant 7Q');
    expect(submitted.ok).toBe(false);
  });

  it('completes the panel, then keeps the award a human decision', () => {
    const drafted = saveDraft(panel(), 'J-A', 'Plant 7Q', FULL);
    const submitted = submitCard(drafted.state, 'J-A', 'Plant 7Q');
    expect(submitted.ok).toBe(true);
    const view = panelView(submitted.state, 'Plant 7Q');
    // 84, 84, 85 -> mean 84.3 (one decimal).
    expect(view.meanTotal).toBe(84.3);
    expect(view.indicativeBand?.code).toBe('AM');
    expect(view.decision).toBeNull();

    // The panel may decide differently from the arithmetic.
    const decided = recordDecision(submitted.state, 'Plant 7Q', 'No award');
    expect(decided.ok).toBe(true);
    expect(panelView(decided.state, 'Plant 7Q').decision).toEqual({
      blindHandle: 'Plant 7Q',
      outcome: 'No award',
      recordedAs: 'human_panel_decision',
    });
    expect(recordDecision(decided.state, 'Plant 7Q', 'AM (demo)').ok).toBe(false);
  });

  it('makes a submitted card final', () => {
    const submitted = submitCard(saveDraft(panel(), 'J-A', 'Plant 2M', FULL).state, 'J-A', 'Plant 2M');
    const edit = saveDraft(submitted.state, 'J-A', 'Plant 2M', { ...FULL, Form: 30 });
    expect(edit.ok).toBe(false);
    expect(submitCard(submitted.state, 'J-A', 'Plant 2M').ok).toBe(false);
  });

  it('keeps one judge from editing another judge’s card', () => {
    // J-B submitted 7Q; J-A drafting 7Q creates J-A's own card, J-B's stays intact.
    const drafted = saveDraft(panel(), 'J-A', 'Plant 7Q', { Form: 1 });
    const jb = drafted.state.cards.find((c) => c.judgeId === 'J-B' && c.blindHandle === 'Plant 7Q')!;
    expect(jb.points.Form).toBe(26);
    expect(jb.submitted).toBe(true);
  });
});

const crm = (): CrmState => ({ members: DEMO_MEMBERS, ledger: [], audit: [] });
const ALL = { search: '', level: 'all' as const, status: 'all' as const };

describe('Society CRM demo rules', () => {
  it('derives active, grace and lapsed from the expiry date', () => {
    expect(membershipStatus({ expires: '2026-12-31', level: 'individual' }, DEMO_TODAY)).toBe('active');
    expect(membershipStatus({ expires: '2026-11-30', level: 'student' }, DEMO_TODAY)).toBe('grace');
    expect(membershipStatus({ expires: '2026-06-30', level: 'individual' }, DEMO_TODAY)).toBe('lapsed');
    expect(membershipStatus({ expires: '2000-01-01', level: 'life' }, DEMO_TODAY)).toBe('active');
  });

  it('shows staff only their own society and refuses the other', () => {
    const a = roster(crm(), DEMO_OPERATOR_ROLES, 'soc-a', ALL, DEMO_TODAY);
    expect(a.ok).toBe(true);
    if (a.ok) expect(a.rows.every((r) => r.societyId === 'soc-a')).toBe(true);
    const b = roster(crm(), DEMO_OPERATOR_ROLES, 'soc-b', ALL, DEMO_TODAY);
    expect(b.ok).toBe(false);
  });

  it('filters by status and search', () => {
    const lapsed = roster(crm(), DEMO_OPERATOR_ROLES, 'soc-a', { ...ALL, status: 'lapsed' }, DEMO_TODAY);
    expect(lapsed.ok && lapsed.rows.map((r) => r.handle)).toEqual(['Member A-0004']);
    const found = roster(crm(), DEMO_OPERATOR_ROLES, 'soc-a', { ...ALL, search: 'a-0002' }, DEMO_TODAY);
    expect(found.ok && found.rows.map((r) => r.id)).toEqual(['soc-a-m2']);
  });

  it('renews from today for a lapsed member, records a ledger note and an audit line', () => {
    const result = renew(crm(), DEMO_OPERATOR_ROLES, 'soc-a', 'soc-a-m4', DEMO_TODAY);
    expect(result.ok).toBe(true);
    expect(result.state.members.find((m) => m.id === 'soc-a-m4')?.expires).toBe('2027-12-10');
    expect(result.state.ledger).toHaveLength(1);
    expect(result.state.ledger[0].note).toMatch(/no payment was taken/i);
    expect(result.state.audit[0].action).toBe('renewed to 2027-12-10');
  });

  it('renews from the current expiry for an active member', () => {
    const result = renew(crm(), DEMO_OPERATOR_ROLES, 'soc-a', 'soc-a-m1', DEMO_TODAY);
    expect(result.state.members.find((m) => m.id === 'soc-a-m1')?.expires).toBe('2028-03-31');
  });

  it('refuses cross-tenant and life renewals', () => {
    expect(renew(crm(), DEMO_OPERATOR_ROLES, 'soc-b', 'soc-b-m1', DEMO_TODAY).ok).toBe(false);
    expect(renew(crm(), DEMO_OPERATOR_ROLES, 'soc-a', 'soc-b-m1', DEMO_TODAY).ok).toBe(false);
    expect(renew(crm(), DEMO_OPERATOR_ROLES, 'soc-a', 'soc-a-m5', DEMO_TODAY).ok).toBe(false);
  });
});

describe('Volunteer demo rules', () => {
  const vs = () => ({ assignments: DEMO_ASSIGNMENTS });

  it('refuses a full shift and a duplicate', () => {
    expect(assign(vs(), DEMO_SHIFTS, 's1', 'Volunteer V-01').ok).toBe(false);
    const filled = assign(vs(), DEMO_SHIFTS, 's1', 'Volunteer V-05');
    expect(filled.ok).toBe(true);
    expect(assign(filled.state, DEMO_SHIFTS, 's1', 'Volunteer V-06').ok).toBe(false);
  });

  it('refuses overlapping shifts on the same day but allows another day', () => {
    // V-02 is on s2 (Sat 09:00-12:00); s3 is Sat 10:00-14:00.
    const clash = assign(vs(), DEMO_SHIFTS, 's3', 'Volunteer V-02');
    expect(clash.ok).toBe(false);
    expect(assign(vs(), DEMO_SHIFTS, 's4', 'Volunteer V-02').ok).toBe(true);
  });

  it('checks in once and will not remove a checked-in volunteer', () => {
    const inn = checkIn(vs(), 's2', 'Volunteer V-02');
    expect(inn.ok).toBe(true);
    expect(checkIn(inn.state, 's2', 'Volunteer V-02').ok).toBe(false);
    expect(unassign(inn.state, 's2', 'Volunteer V-02').ok).toBe(false);
    expect(unassign(vs(), 's2', 'Volunteer V-03').ok).toBe(true);
  });

  it('reports open slots per shift', () => {
    const open = coverage(vs(), DEMO_SHIFTS).map((c) => c.open);
    expect(open).toEqual([1, 1, 1, 2, 1]);
  });
});

describe('synthetic fixtures', () => {
  const text = JSON.stringify(fixtures);

  it('carry no contact details or payment instruments', () => {
    expect(text).not.toMatch(/@[a-z0-9-]+\./i); // email
    expect(text).not.toMatch(/\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/); // phone-like
    expect(text).not.toMatch(/\b\d{13,19}\b/); // card-like number
    expect(text).not.toMatch(/\b(street|avenue|road|apt|suite)\b/i);
  });

  it('name people only by opaque handle', () => {
    const people = [
      ...fixtures.DEMO_EXHIBITORS,
      ...fixtures.DEMO_VOLUNTEERS,
      ...fixtures.DEMO_JUDGES.map((j) => j.handle),
      ...fixtures.DEMO_MEMBERS.map((m) => m.handle),
    ];
    for (const handle of people) {
      expect(handle).toMatch(/^(Exhibitor EX|Volunteer V|Judge J|Member [AB])-[0-9A-Z]+$/);
    }
  });

  it('label every show and society as synthetic', () => {
    expect(fixtures.DEMO_SHOW.name).toMatch(/Synthetic/);
    for (const society of fixtures.DEMO_SOCIETIES) expect(society.name).toMatch(/^Synthetic /);
  });
});

describe('demo source stays offline (NO_API_MODE)', () => {
  const dir = resolve(process.cwd(), 'src');
  const files = [
    ...readdirSync(join(dir, 'features/product-demos'))
      .filter((f) => !f.includes('.test.'))
      .map((f) => join(dir, 'features/product-demos', f)),
    ...['ShowOsDemo', 'JudgeDemo', 'SocietyCrmDemo', 'VolunteerDemo'].map((p) => join(dir, 'pages', `${p}.tsx`)),
  ];

  it('makes no network or model call', () => {
    expect(files.length).toBe(14);
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(/\bfetch\(|XMLHttpRequest|axios|WebSocket|sendBeacon|@\/lib\/api|supabase|openai|anthropic/i);
    }
  });
});
