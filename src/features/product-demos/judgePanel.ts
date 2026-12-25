import { judgingOrganization, scorePracticeSheet, type JudgingBand } from '@/lib/judgingPractice';

/**
 * Judge demo: blind, per-judge scorecards and a panel view.
 *
 * Arithmetic comes from the recovered practice engine (`scorePracticeSheet`),
 * so the demo and the practice sheet cannot drift apart. The rules the demo
 * adds are the show-day ones from the backend judging contract (#473, #1704):
 *
 * - a judge sees plants by blind handle only and edits only their own card;
 * - a submitted card is final; it cannot be edited again;
 * - the panel sees an indicative band only once every assigned judge has
 *   submitted, and even then it is not an award: a human panel decision is a
 *   separate, explicit action.
 */

export const DEMO_RUBRIC = { organization: 'AOS', category: 'flower' } as const;
export const JUDGES_PER_PLANT = 3;

export type Scorecard = {
  judgeId: string;
  blindHandle: string;
  points: Record<string, number | null>;
  submitted: boolean;
};

export type PanelDecision = { blindHandle: string; outcome: string; recordedAs: 'human_panel_decision' };

export type PanelState = { cards: Scorecard[]; decisions: PanelDecision[] };

export type PanelResult =
  | { ok: true; state: PanelState; reason?: undefined }
  | { ok: false; state: PanelState; reason: string };

export function rubricCriteria() {
  const org = judgingOrganization(DEMO_RUBRIC.organization);
  return org?.categories[DEMO_RUBRIC.category] ?? [];
}

export function findCard(state: PanelState, judgeId: string, blindHandle: string): Scorecard | undefined {
  return state.cards.find((c) => c.judgeId === judgeId && c.blindHandle === blindHandle);
}

export function scoreCard(card: Pick<Scorecard, 'points'>) {
  return scorePracticeSheet(DEMO_RUBRIC.organization, DEMO_RUBRIC.category, card.points);
}

export function saveDraft(
  state: PanelState,
  judgeId: string,
  blindHandle: string,
  points: Record<string, number | null>,
): PanelResult {
  const existing = findCard(state, judgeId, blindHandle);
  if (existing?.submitted) return { ok: false, state, reason: 'This scorecard is submitted and can no longer be changed.' };
  if (state.decisions.some((d) => d.blindHandle === blindHandle)) {
    return { ok: false, state, reason: 'The panel has already decided this plant.' };
  }
  const card: Scorecard = { judgeId, blindHandle, points: { ...points }, submitted: false };
  const cards = existing
    ? state.cards.map((c) => (c === existing ? card : c))
    : [...state.cards, card];
  return { ok: true, state: { ...state, cards } };
}

export function submitCard(state: PanelState, judgeId: string, blindHandle: string): PanelResult {
  const existing = findCard(state, judgeId, blindHandle);
  if (!existing) return { ok: false, state, reason: 'Score the plant before submitting.' };
  if (existing.submitted) return { ok: false, state, reason: 'Already submitted.' };
  const scored = scoreCard(existing);
  if (!scored?.complete) {
    return { ok: false, state, reason: `Score every criterion first (${scored?.unscored.join(', ')}).` };
  }
  return {
    ok: true,
    state: { ...state, cards: state.cards.map((c) => (c === existing ? { ...c, submitted: true } : c)) },
  };
}

export type PlantPanelView = {
  blindHandle: string;
  submitted: number;
  required: number;
  /** Mean of submitted totals, only once every judge has submitted. */
  meanTotal: number | null;
  /** Indicative band for the mean. Never an award. */
  indicativeBand: JudgingBand | null;
  decision: PanelDecision | null;
};

export function panelView(state: PanelState, blindHandle: string): PlantPanelView {
  const submitted = state.cards.filter((c) => c.blindHandle === blindHandle && c.submitted);
  const complete = submitted.length >= JUDGES_PER_PLANT;
  const totals = submitted.map((c) => scoreCard(c)?.total ?? 0);
  const meanTotal = complete ? Math.round((totals.reduce((a, b) => a + b, 0) / totals.length) * 10) / 10 : null;
  const org = judgingOrganization(DEMO_RUBRIC.organization);
  const indicativeBand =
    meanTotal === null || !org
      ? null
      : ([...org.bands].sort((a, b) => b.minScore - a.minScore).find((b) => b.minScore > 0 && meanTotal >= b.minScore) ??
        null);
  return {
    blindHandle,
    submitted: submitted.length,
    required: JUDGES_PER_PLANT,
    meanTotal,
    indicativeBand,
    decision: state.decisions.find((d) => d.blindHandle === blindHandle) ?? null,
  };
}

/**
 * Record the human panel's decision. Refused until every judge has submitted.
 * The outcome is whatever the panel chooses: it does not have to equal the
 * indicative band, because the band is arithmetic and the award is judgement.
 */
export function recordDecision(state: PanelState, blindHandle: string, outcome: string): PanelResult {
  const view = panelView(state, blindHandle);
  if (view.meanTotal === null) {
    return { ok: false, state, reason: `Waiting for scorecards (${view.submitted}/${view.required} submitted).` };
  }
  if (view.decision) return { ok: false, state, reason: 'The panel has already decided this plant.' };
  if (!outcome.trim()) return { ok: false, state, reason: 'Choose an outcome.' };
  return {
    ok: true,
    state: {
      ...state,
      decisions: [...state.decisions, { blindHandle, outcome, recordedAs: 'human_panel_decision' }],
    },
  };
}
