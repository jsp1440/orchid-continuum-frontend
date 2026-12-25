/**
 * SYNTHETIC fixtures for the Calyx product demos (ShowOS, Judge, Society CRM,
 * Volunteer Management).
 *
 * Every record here is invented. No real member, donor, volunteer, exhibitor
 * or judge appears: people are opaque handles ("Exhibitor EX-03", "Member
 * A-0007"), societies and shows carry the word "Synthetic" in their names,
 * and no record carries an email address, telephone number, street address
 * or payment instrument. Plant label text is what an exhibitor might write on
 * an entry card; it is display text, not a resolved taxon, and the demos say
 * so.
 *
 * Nothing in this module is fetched, and nothing the demos derive from it is
 * sent anywhere. The demos run entirely in the browser (NO_API_MODE): no
 * backend call, no model call, no production service.
 */

export const SYNTHETIC_DATA_NOTICE =
  'Synthetic demo data. Every show, society, person and score on this page is invented for demonstration; nothing is saved or sent anywhere.';

/** Marker carried by every fixture so a test can prove nothing real slipped in. */
export const SYNTHETIC_MARKER = 'synthetic-demo' as const;

// ---------------------------------------------------------------------------
// ShowOS
// ---------------------------------------------------------------------------

export type EntryStatus = 'registered' | 'checked_in' | 'staged' | 'withdrawn';

export type ShowClass = { code: string; name: string };

export type ShowEntry = {
  id: string;
  /** Opaque exhibitor handle. Never a name. */
  exhibitor: string;
  /** Label text as entered on the entry card. Not a resolved taxon. */
  labelText: string;
  classCode: string;
  status: EntryStatus;
  /** Show-day tag code, assigned when the entry is staged on the bench. */
  tagCode: string | null;
  source: typeof SYNTHETIC_MARKER;
};

export type SyntheticShow = {
  id: string;
  name: string;
  venue: string;
  dates: string;
  judgingLocked: boolean;
  source: typeof SYNTHETIC_MARKER;
};

export const DEMO_SHOW: SyntheticShow = {
  id: 'show-demo-1',
  name: 'Synthetic Spring Orchid Show (demo)',
  venue: 'Demo Hall B (fictional venue)',
  dates: 'Saturday–Sunday, demo weekend',
  judgingLocked: false,
  source: SYNTHETIC_MARKER,
};

export const DEMO_CLASSES: ShowClass[] = [
  { code: 'C01', name: 'Cattleya alliance, species' },
  { code: 'C02', name: 'Cattleya alliance, hybrids' },
  { code: 'P01', name: 'Paphiopedilum, any' },
  { code: 'D01', name: 'Dendrobium, any' },
  { code: 'M01', name: 'Miniatures under 15 cm' },
];

export const DEMO_EXHIBITORS = ['EX-01', 'EX-02', 'EX-03', 'EX-04', 'EX-05'].map(
  (code) => `Exhibitor ${code}`,
);

const entry = (
  id: string,
  exhibitor: number,
  labelText: string,
  classCode: string,
  status: EntryStatus,
  tagCode: string | null = null,
): ShowEntry => ({
  id,
  exhibitor: DEMO_EXHIBITORS[exhibitor],
  labelText,
  classCode,
  status,
  tagCode,
  source: SYNTHETIC_MARKER,
});

export const DEMO_ENTRIES: ShowEntry[] = [
  entry('E-001', 0, 'Cattleya walkeriana', 'C01', 'staged', 'T-C01-001'),
  entry('E-002', 1, 'Cattleya maxima (as labelled)', 'C01', 'staged', 'T-C01-002'),
  entry('E-003', 2, 'Rlc. hybrid, unlabelled grex', 'C02', 'checked_in'),
  entry('E-004', 3, 'Paphiopedilum rothschildianum', 'P01', 'staged', 'T-P01-001'),
  entry('E-005', 4, 'Paph. Maudiae type', 'P01', 'registered'),
  entry('E-006', 0, 'Dendrobium cuthbertsonii', 'D01', 'checked_in'),
  entry('E-007', 1, 'Dendrobium kingianum', 'D01', 'registered'),
  entry('E-008', 2, 'Masdevallia sp. (exhibitor unsure)', 'M01', 'registered'),
  entry('E-009', 3, 'Pleurothallis sp.', 'M01', 'withdrawn'),
];

// ---------------------------------------------------------------------------
// Judge
// ---------------------------------------------------------------------------

export type DemoJudge = { id: string; handle: string };

export const DEMO_JUDGES: DemoJudge[] = [
  { id: 'J-A', handle: 'Judge J-A' },
  { id: 'J-B', handle: 'Judge J-B' },
  { id: 'J-C', handle: 'Judge J-C' },
];

/**
 * Plants presented to the judging panel by blind handle only. The handle is
 * deliberately unrelated to the entry id, the exhibitor and the tag code.
 */
export type BlindPlant = { blindHandle: string; classCode: string; labelText: string };

export const DEMO_BLIND_PLANTS: BlindPlant[] = [
  { blindHandle: 'Plant 7Q', classCode: 'C01', labelText: 'Cattleya walkeriana' },
  { blindHandle: 'Plant 2M', classCode: 'C01', labelText: 'Cattleya maxima (as labelled)' },
  { blindHandle: 'Plant 9K', classCode: 'P01', labelText: 'Paphiopedilum rothschildianum' },
];

/** Scorecards other synthetic judges already submitted, so the panel view has content. */
export const DEMO_SUBMITTED_SCORES: Array<{
  judgeId: string;
  blindHandle: string;
  points: Record<string, number>;
}> = [
  {
    judgeId: 'J-B',
    blindHandle: 'Plant 7Q',
    points: { Form: 26, Color: 13, 'Substance/Texture': 13, Size: 8, Floriferousness: 12, 'Stem and Presentation': 12 },
  },
  {
    judgeId: 'J-C',
    blindHandle: 'Plant 7Q',
    points: { Form: 25, Color: 12, 'Substance/Texture': 13, Size: 8, Floriferousness: 13, 'Stem and Presentation': 13 },
  },
  {
    judgeId: 'J-B',
    blindHandle: 'Plant 9K',
    points: { Form: 22, Color: 11, 'Substance/Texture': 12, Size: 7, Floriferousness: 10, 'Stem and Presentation': 11 },
  },
];

// ---------------------------------------------------------------------------
// Society CRM
// ---------------------------------------------------------------------------

export type MembershipLevel = 'individual' | 'household' | 'student' | 'life';
export type MembershipStatus = 'active' | 'grace' | 'lapsed';

export type SyntheticSociety = { id: string; name: string; source: typeof SYNTHETIC_MARKER };

export type SyntheticMember = {
  id: string;
  societyId: string;
  /** Opaque handle. Never a name, email or phone number. */
  handle: string;
  level: MembershipLevel;
  /** ISO date (YYYY-MM-DD). */
  expires: string;
  source: typeof SYNTHETIC_MARKER;
};

export const DEMO_SOCIETIES: SyntheticSociety[] = [
  { id: 'soc-a', name: 'Synthetic Orchid Society A', source: SYNTHETIC_MARKER },
  { id: 'soc-b', name: 'Synthetic Orchid Society B', source: SYNTHETIC_MARKER },
];

const member = (
  societyId: string,
  n: number,
  level: MembershipLevel,
  expires: string,
): SyntheticMember => {
  const prefix = societyId === 'soc-a' ? 'A' : 'B';
  return {
    id: `${societyId}-m${n}`,
    societyId,
    handle: `Member ${prefix}-${String(n).padStart(4, '0')}`,
    level,
    expires,
    source: SYNTHETIC_MARKER,
  };
};

export const DEMO_MEMBERS: SyntheticMember[] = [
  member('soc-a', 1, 'individual', '2027-03-31'),
  member('soc-a', 2, 'household', '2026-12-31'),
  member('soc-a', 3, 'student', '2026-11-30'),
  member('soc-a', 4, 'individual', '2026-06-30'),
  member('soc-a', 5, 'life', '9999-12-31'),
  member('soc-a', 6, 'household', '2027-01-31'),
  member('soc-a', 7, 'individual', '2026-12-15'),
  member('soc-b', 1, 'individual', '2027-05-31'),
  member('soc-b', 2, 'student', '2026-10-31'),
  member('soc-b', 3, 'household', '2027-02-28'),
];

/** The fixed "today" the demos reason against, so screenshots and tests are reproducible. */
export const DEMO_TODAY = '2026-12-10';

/**
 * The signed-in demo operator's roles. Staff in Society A only: Society B's
 * admin views must refuse, which is the tenant-isolation property the demo shows.
 */
export const DEMO_OPERATOR_ROLES: Record<string, 'staff' | 'member'> = {
  'soc-a': 'staff',
  'soc-b': 'member',
};

// ---------------------------------------------------------------------------
// Volunteer Management
// ---------------------------------------------------------------------------

export type VolunteerRoleFixture = { id: string; name: string };

export type VolunteerShiftFixture = {
  id: string;
  roleId: string;
  day: 'Sat' | 'Sun';
  /** 24-hour HH:MM. */
  start: string;
  end: string;
  capacity: number;
};

export const DEMO_VOLUNTEER_ROLES: VolunteerRoleFixture[] = [
  { id: 'r-entry', name: 'Entry desk' },
  { id: 'r-clerk', name: 'Judging clerk' },
  { id: 'r-sales', name: 'Plant sales floor' },
];

export const DEMO_SHIFTS: VolunteerShiftFixture[] = [
  { id: 's1', roleId: 'r-entry', day: 'Sat', start: '08:00', end: '11:00', capacity: 2 },
  { id: 's2', roleId: 'r-clerk', day: 'Sat', start: '09:00', end: '12:00', capacity: 3 },
  { id: 's3', roleId: 'r-sales', day: 'Sat', start: '10:00', end: '14:00', capacity: 2 },
  { id: 's4', roleId: 'r-sales', day: 'Sun', start: '10:00', end: '14:00', capacity: 2 },
  { id: 's5', roleId: 'r-entry', day: 'Sun', start: '08:00', end: '10:00', capacity: 1 },
];

export const DEMO_VOLUNTEERS = ['V-01', 'V-02', 'V-03', 'V-04', 'V-05', 'V-06'].map(
  (code) => `Volunteer ${code}`,
);

export const DEMO_ASSIGNMENTS: Array<{ shiftId: string; volunteer: string; checkedIn: boolean }> = [
  { shiftId: 's1', volunteer: 'Volunteer V-01', checkedIn: true },
  { shiftId: 's2', volunteer: 'Volunteer V-02', checkedIn: false },
  { shiftId: 's2', volunteer: 'Volunteer V-03', checkedIn: false },
  { shiftId: 's3', volunteer: 'Volunteer V-04', checkedIn: false },
];
