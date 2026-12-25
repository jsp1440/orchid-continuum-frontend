import { SYNTHETIC_MARKER } from './synthetic';

/**
 * Orchid GrowMatch, synthetic demo (defined in backend #1003).
 *
 * #1003: GrowMatch "should compare plant requirements/evidence to the user's
 * actual or selected growing location. Never fabricate environmental data or
 * culture requirements. Return insufficient-evidence states when needed." The
 * Buying Companion's summary is one of strong match / workable with caveats /
 * poor match / insufficient evidence, and it is advisory.
 *
 * This engine is deterministic and uses no model. It reuses the live
 * Conservatory comparison vocabulary from "Could I grow this?"
 * (`/api/conservatory/locations/suitability`): per variable an outcome of
 * `within`, `outside`, `conflicting` or `unassessable` with the same reason
 * codes, so the demo and the live page cannot drift into two meanings.
 *
 * The requirement profiles below are SYNTHETIC and attached to invented demo
 * profiles, not to real species, precisely so that nothing here can be read
 * as cultivation evidence about an actual orchid. The frontend holds no
 * species cultivation ranges to reuse; the live ranges come from the backend
 * evidence store.
 */

export type GrowVariable = 'temperature_c' | 'relative_humidity_pct' | 'light_ppfd_umol_m2_s';

export const GROW_VARIABLES: Array<{ key: GrowVariable; label: string; unit: string }> = [
  { key: 'temperature_c', label: 'Temperature', unit: '°C' },
  { key: 'relative_humidity_pct', label: 'Relative humidity', unit: '%' },
  { key: 'light_ppfd_umol_m2_s', label: 'Light (PPFD)', unit: 'µmol/m²/s' },
];

export type Bound = { min: number; max: number; source: string };

export type RequirementProfile = {
  id: string;
  label: string;
  /** Per variable: zero sources (no evidence), one, or several that may disagree. */
  bounds: Partial<Record<GrowVariable, Bound[]>>;
  source: typeof SYNTHETIC_MARKER;
};

export type DemoLocation = {
  id: string;
  name: string;
  kind: string;
  /** Latest synthetic reading per variable; absent means nothing recorded. */
  readings: Partial<Record<GrowVariable, { value: number; ageDays: number }>>;
  source: typeof SYNTHETIC_MARKER;
};

const S = (n: number) => `Synthetic source ${n} (illustrative, not cultivation evidence)`;

export const DEMO_PROFILES: RequirementProfile[] = [
  {
    id: 'cool',
    label: 'Demo profile: cool-growing',
    bounds: {
      temperature_c: [{ min: 10, max: 22, source: S(1) }],
      relative_humidity_pct: [{ min: 60, max: 90, source: S(1) }],
      light_ppfd_umol_m2_s: [{ min: 80, max: 250, source: S(1) }],
    },
    source: SYNTHETIC_MARKER,
  },
  {
    id: 'warm',
    label: 'Demo profile: warm-growing',
    bounds: {
      temperature_c: [{ min: 20, max: 32, source: S(2) }],
      relative_humidity_pct: [{ min: 55, max: 85, source: S(2) }],
      light_ppfd_umol_m2_s: [{ min: 150, max: 450, source: S(2) }],
    },
    source: SYNTHETIC_MARKER,
  },
  {
    id: 'disputed',
    label: 'Demo profile: intermediate, sources disagree',
    bounds: {
      temperature_c: [
        { min: 14, max: 26, source: S(3) },
        { min: 18, max: 30, source: S(4) },
      ],
      relative_humidity_pct: [{ min: 50, max: 80, source: S(3) }],
      // No light evidence at all.
    },
    source: SYNTHETIC_MARKER,
  },
  {
    id: 'unknown',
    label: 'Demo profile: no evidence held',
    bounds: {},
    source: SYNTHETIC_MARKER,
  },
];

export const DEMO_LOCATIONS: DemoLocation[] = [
  {
    id: 'loc-gh',
    name: 'Demo greenhouse, cool bench',
    kind: 'greenhouse_bench',
    readings: {
      temperature_c: { value: 16, ageDays: 1 },
      relative_humidity_pct: { value: 72, ageDays: 1 },
      light_ppfd_umol_m2_s: { value: 180, ageDays: 3 },
    },
    source: SYNTHETIC_MARKER,
  },
  {
    id: 'loc-win',
    name: 'Demo south windowsill',
    kind: 'windowsill',
    readings: {
      temperature_c: { value: 24, ageDays: 2 },
      relative_humidity_pct: { value: 40, ageDays: 2 },
      light_ppfd_umol_m2_s: { value: 320, ageDays: 9 },
    },
    source: SYNTHETIC_MARKER,
  },
  {
    id: 'loc-shade',
    name: 'Demo shade house (no light meter)',
    kind: 'shade_house',
    readings: {
      temperature_c: { value: 18, ageDays: 4 },
      relative_humidity_pct: { value: 80, ageDays: 4 },
    },
    source: SYNTHETIC_MARKER,
  },
  {
    id: 'loc-tent',
    name: 'Demo grow tent (temperature only)',
    kind: 'indoor_growing_area',
    readings: {
      temperature_c: { value: 25, ageDays: 0 },
    },
    source: SYNTHETIC_MARKER,
  },
];

export type Outcome = 'within' | 'outside' | 'conflicting' | 'unassessable';

export type VariableAssessment = {
  variable: GrowVariable;
  outcome: Outcome;
  reason?:
    | 'NO_CONDITION_RECORDED'
    | 'NO_REQUIREMENT_EVIDENCE'
    | 'NO_CONDITION_AND_NO_REQUIREMENT';
  value?: number;
  bounds: Bound[];
  breached?: { bound: 'minimum' | 'maximum'; limit: number };
  ageDays?: number;
  explanation: string;
};

export type MatchSummary = 'strong_match' | 'workable_with_caveats' | 'poor_match' | 'insufficient_evidence';

export const SUMMARY_COPY: Record<MatchSummary, { label: string; rule: string }> = {
  strong_match: {
    label: 'Strong match',
    rule: 'Every variable was compared and every one was inside the known range.',
  },
  workable_with_caveats: {
    label: 'Workable with caveats',
    rule: 'At least two variables were compared, none was outside, but something could not be settled.',
  },
  poor_match: {
    label: 'Poor match',
    rule: 'At least one compared variable is outside the known range. A known incompatibility is reported even when little else could be compared.',
  },
  insufficient_evidence: {
    label: 'Insufficient evidence',
    rule: 'Nothing compared was outside, but fewer than two variables could be compared, so no judgement is offered.',
  },
};

/** Minimum number of variables that must be compared (within/outside) to offer any summary. */
export const MIN_COMPARED = 2;

export function assessVariable(profile: RequirementProfile, location: DemoLocation, variable: GrowVariable): VariableAssessment {
  const bounds = profile.bounds[variable] ?? [];
  const reading = location.readings[variable];
  const meta = GROW_VARIABLES.find((v) => v.key === variable)!;
  if (!reading && bounds.length === 0) {
    return { variable, outcome: 'unassessable', reason: 'NO_CONDITION_AND_NO_REQUIREMENT', bounds, explanation: `${meta.label}: no reading here and no evidence for this profile.` };
  }
  if (!reading) {
    return { variable, outcome: 'unassessable', reason: 'NO_CONDITION_RECORDED', bounds, explanation: `${meta.label}: nothing recorded at this location.` };
  }
  if (bounds.length === 0) {
    return { variable, outcome: 'unassessable', reason: 'NO_REQUIREMENT_EVIDENCE', bounds, value: reading.value, ageDays: reading.ageDays, explanation: `${meta.label}: no evidence held for this profile.` };
  }
  const distinct = new Set(bounds.map((b) => `${b.min}:${b.max}`));
  if (distinct.size > 1) {
    return {
      variable,
      outcome: 'conflicting',
      bounds,
      value: reading.value,
      ageDays: reading.ageDays,
      explanation: `${meta.label}: ${bounds.length} sources give different ranges (${bounds.map((b) => `${b.min}–${b.max}`).join(' vs ')}), so no single comparison is made.`,
    };
  }
  const [{ min, max }] = bounds;
  const unit = meta.unit;
  if (reading.value < min) {
    return { variable, outcome: 'outside', bounds, value: reading.value, ageDays: reading.ageDays, breached: { bound: 'minimum', limit: min }, explanation: `${meta.label}: ${reading.value} ${unit} is below the known minimum of ${min} ${unit}.` };
  }
  if (reading.value > max) {
    return { variable, outcome: 'outside', bounds, value: reading.value, ageDays: reading.ageDays, breached: { bound: 'maximum', limit: max }, explanation: `${meta.label}: ${reading.value} ${unit} is above the known maximum of ${max} ${unit}.` };
  }
  return { variable, outcome: 'within', bounds, value: reading.value, ageDays: reading.ageDays, explanation: `${meta.label}: ${reading.value} ${unit} is inside ${min}–${max} ${unit}.` };
}

export type LocationMatch = {
  location: DemoLocation;
  assessments: VariableAssessment[];
  compared: number;
  summary: MatchSummary;
  /** The oldest reading behind a within/outside verdict. */
  oldestVerdictAgeDays: number | null;
};

export function summarise(assessments: VariableAssessment[]): MatchSummary {
  const compared = assessments.filter((a) => a.outcome === 'within' || a.outcome === 'outside');
  // Order matters and is part of the contract: a known incompatibility is
  // never hidden behind "insufficient evidence".
  if (compared.some((a) => a.outcome === 'outside')) return 'poor_match';
  if (compared.length < MIN_COMPARED) return 'insufficient_evidence';
  if (compared.length === assessments.length) return 'strong_match';
  return 'workable_with_caveats';
}

export function growMatch(profile: RequirementProfile, locations: DemoLocation[] = DEMO_LOCATIONS): LocationMatch[] {
  // Locations are returned in their own order, never sorted by score: which
  // bench to use depends on room, season and the grower, none of which is here.
  return locations.map((location) => {
    const assessments = GROW_VARIABLES.map((v) => assessVariable(profile, location, v.key));
    const verdicts = assessments.filter((a) => a.outcome === 'within' || a.outcome === 'outside');
    return {
      location,
      assessments,
      compared: verdicts.length,
      summary: summarise(assessments),
      oldestVerdictAgeDays: verdicts.length ? Math.max(...verdicts.map((a) => a.ageDays ?? 0)) : null,
    };
  });
}

export function profileById(id: string | null | undefined): RequirementProfile | undefined {
  return DEMO_PROFILES.find((p) => p.id === id);
}
