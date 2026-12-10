import React, { useState } from 'react';
import { Link } from 'react-router-dom';

import PageShell from '@/components/orchid/PageShell';
import { RUBRIC_PROVENANCE } from '@/lib/judgingPractice';
import SyntheticDemoBanner, {
  DemoCard,
  DemoNotice,
  demoButton,
  demoInput,
} from '@/features/product-demos/SyntheticDemoBanner';
import {
  DEMO_RUBRIC,
  findCard,
  panelView,
  recordDecision,
  rubricCriteria,
  saveDraft,
  scoreCard,
  submitCard,
  type PanelState,
} from '@/features/product-demos/judgePanel';
import {
  DEMO_BLIND_PLANTS,
  DEMO_JUDGES,
  DEMO_SUBMITTED_SCORES,
} from '@/features/product-demos/synthetic';

const initialPanel = (): PanelState => ({
  cards: DEMO_SUBMITTED_SCORES.map((s) => ({ ...s, points: { ...s.points }, submitted: true })),
  decisions: [],
});

/**
 * Calyx Judge — blind, per-judge scoring, as a synthetic demo.
 *
 * The live judge portal (per-judge credentials against backend #1704) is
 * frontend PR #895 and stays the authoritative implementation; this demo does
 * not call it and does not replace it. It shows the same rules on invented
 * data so the journey can be walked on a phone without a show, a backend or a
 * credential.
 */
export default function JudgeDemo() {
  const [panel, setPanel] = useState<PanelState>(initialPanel);
  const [judgeId, setJudgeId] = useState(DEMO_JUDGES[0].id);
  const [blindHandle, setBlindHandle] = useState(DEMO_BLIND_PLANTS[0].blindHandle);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'refused'; text: string } | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, string>>({});

  const criteria = rubricCriteria();
  const card = findCard(panel, judgeId, blindHandle);
  const points = card?.points ?? {};
  const scored = scoreCard({ points });
  const plant = DEMO_BLIND_PLANTS.find((p) => p.blindHandle === blindHandle)!;

  const run = (result: { ok: boolean; state: PanelState; reason?: string }, okText: string) => {
    setPanel(result.state);
    setNotice(result.ok ? { tone: 'ok', text: okText } : { tone: 'refused', text: result.reason ?? 'Refused.' });
  };

  const setPoint = (criterion: string, raw: string) => {
    const value = raw === '' ? null : Number(raw);
    run(saveDraft(panel, judgeId, blindHandle, { ...points, [criterion]: value }), 'Draft saved on this device.');
  };

  return (
    <PageShell
      eyebrow="Calyx Judge · demo"
      title="Judge blind"
      titleAccent="score your own card, decide as a panel."
      intro="Each judge sees plants by a blind handle, scores only their own card, and submits once. The panel sees the arithmetic only when every card is in, and the award stays a human decision."
      showDemoBanner={false}
    >
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-10">
        <SyntheticDemoBanner product="Calyx Judge" />

        <div className="grid gap-6 lg:grid-cols-2">
          <DemoCard title="Your scorecard">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm text-white/70">
                Signed in as (demo)
                <select aria-label="Judge" className={demoInput} value={judgeId} onChange={(e) => { setJudgeId(e.target.value); setNotice(null); }}>
                  {DEMO_JUDGES.map((j) => <option key={j.id} value={j.id}>{j.handle}</option>)}
                </select>
              </label>
              <label className="text-sm text-white/70">
                Plant
                <select aria-label="Plant" className={demoInput} value={blindHandle} onChange={(e) => { setBlindHandle(e.target.value); setNotice(null); }}>
                  {DEMO_BLIND_PLANTS.map((p) => <option key={p.blindHandle}>{p.blindHandle}</option>)}
                </select>
              </label>
            </div>
            <p className="mt-3 text-xs text-white/55">
              {plant.classCode} · label as entered: “{plant.labelText}”. Exhibitor withheld from judges.
            </p>

            <div className="mt-4 space-y-3">
              {criteria.map((c) => (
                <label key={c.criteria} className="flex items-center justify-between gap-3 text-sm text-white/80">
                  <span>
                    {c.criteria} <span className="text-white/45">/ {c.maxPoints}</span>
                  </span>
                  <input
                    aria-label={c.criteria}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={c.maxPoints}
                    disabled={card?.submitted}
                    value={points[c.criteria] ?? ''}
                    onChange={(e) => setPoint(c.criteria, e.target.value)}
                    className={`${demoInput} max-w-[6rem] text-right`}
                  />
                </label>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-white/80" data-testid="card-total">
                Total {scored?.total ?? 0} / {scored?.maxTotal ?? 0}
                {card?.submitted ? ' · submitted' : scored?.complete ? ' · ready to submit' : ` · ${scored?.unscored.length ?? 0} to score`}
              </div>
              <button
                type="button"
                className={demoButton}
                disabled={card?.submitted}
                onClick={() => run(submitCard(panel, judgeId, blindHandle), 'Scorecard submitted. It is now final.')}
              >
                Submit scorecard
              </button>
            </div>
          </DemoCard>

          <DemoCard title="Panel">
            <ul className="space-y-4" aria-label="Panel results">
              {DEMO_BLIND_PLANTS.map((p) => {
                const view = panelView(panel, p.blindHandle);
                return (
                  <li key={p.blindHandle} className="rounded-xl border border-white/10 bg-black/20 p-3" data-testid={`panel-${p.blindHandle}`}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-white">
                      <span>{p.blindHandle} · {p.classCode}</span>
                      <span className="text-white/60">{view.submitted}/{view.required} cards</span>
                    </div>
                    {view.meanTotal === null ? (
                      <p className="mt-1 text-xs text-white/55">Waiting for every judge. No total is shown from a partial panel.</p>
                    ) : (
                      <p className="mt-1 text-xs text-white/70">
                        Mean {view.meanTotal} · indicative band {view.indicativeBand ? view.indicativeBand.code : 'none'} (arithmetic, not an award)
                      </p>
                    )}
                    {view.decision ? (
                      <p className="mt-2 text-sm text-emerald-200">Panel decision recorded: {view.decision.outcome}</p>
                    ) : view.meanTotal !== null ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <select
                          aria-label={`Outcome for ${p.blindHandle}`}
                          className={`${demoInput} max-w-[12rem]`}
                          value={outcomes[p.blindHandle] ?? ''}
                          onChange={(e) => setOutcomes({ ...outcomes, [p.blindHandle]: e.target.value })}
                        >
                          <option value="">Choose outcome…</option>
                          <option>FCC (demo)</option>
                          <option>AM (demo)</option>
                          <option>HCC (demo)</option>
                          <option>No award</option>
                        </select>
                        <button
                          type="button"
                          className={demoButton}
                          onClick={() => run(recordDecision(panel, p.blindHandle, outcomes[p.blindHandle] ?? ''), `Panel decision recorded for ${p.blindHandle}.`)}
                        >
                          Record panel decision
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs text-white/50">
              Rubric: {DEMO_RUBRIC.organization} {DEMO_RUBRIC.category} — {RUBRIC_PROVENANCE.statement}
            </p>
          </DemoCard>
        </div>

        {notice && <DemoNotice tone={notice.tone}>{notice.text}</DemoNotice>}

        <p className="text-sm text-white/60">
          Back to the <Link className="text-emerald-200 underline" to="/demo/show-os">ShowOS entry desk</Link>, or practise
          on your own with the <Link className="text-emerald-200 underline" to="/education/judging-practice">judging practice sheet</Link>.
        </p>

        <SyntheticDemoBanner product="Calyx Judge" />
      </div>
    </PageShell>
  );
}
