import React, { useEffect, useState } from 'react';
import type { InteractiveSequence } from '@/data/lexiconInteractive';
import { useReducedMotion } from '@/contexts/DisplayPreferences';
import type { TermIndex } from '@/lib/lexiconInteractive';
import { PendingNote } from '../ui';
import { scenes } from './scenes';
import { Citations, FOCUS, SciText, TermText } from './TermText';

const STEP_MS = 6500;

export const SequencePlayer: React.FC<{
  sequence: InteractiveSequence; index: TermIndex; activeSlug?: string; labelFor: (slug: string) => string; onSelect: (slug: string) => void; onCite: (sourceId: string) => void;
}> = ({ sequence, index, activeSlug, labelFor, onSelect, onCite }) => {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const reducedMotion = useReducedMotion();
  const last = sequence.steps.length - 1;
  const current = sequence.steps[Math.min(step, last)];
  const Scene = scenes[sequence.scene];

  useEffect(() => { setStep(0); setPlaying(false); }, [sequence.id]);
  useEffect(() => {
    if (!playing) return undefined;
    if (step >= last) { setPlaying(false); return undefined; }
    const timer = window.setTimeout(() => setStep((value) => value + 1), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, step, last]);

  const go = (next: number) => { setPlaying(false); setStep(Math.max(0, Math.min(last, next))); };
  const button = `min-h-[48px] rounded-full px-5 text-[15px] font-semibold disabled:opacity-40 ${FOCUS}`;

  return (
    <section aria-label={sequence.title}>
      <h3 className="font-serif text-2xl text-stone-900" style={{ fontFamily: 'Georgia, serif' }}><SciText text={sequence.title} /></h3>
      <p className="mt-1 text-[15px] text-stone-600">{sequence.lead}</p>
      <div className="mt-4 overflow-hidden rounded-sm border border-stone-300 bg-[#F4F1E6]">
        {Scene ? <Scene stepId={current.id} reducedMotion={reducedMotion} /> : <div className="p-6"><PendingNote label="No drawing for this sequence yet" /></div>}
      </div>
      <ol className="mt-3 flex gap-1.5" aria-label="Steps">
        {sequence.steps.map((item, i) => (
          <li key={item.id} className="flex-1"><button type="button" onClick={() => go(i)} aria-label={`Step ${i + 1}: ${item.title}`} aria-current={i === step ? 'step' : undefined} className={`flex h-11 w-full items-center rounded-sm ${FOCUS}`}><span className={`h-2 w-full rounded-full ${i <= step ? 'bg-[#6B3FA0]' : 'bg-stone-300'}`} /></button></li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className={`${button} border border-stone-300 bg-white text-stone-800`}>Back</button>
        <button type="button" onClick={() => go(step + 1)} disabled={step === last} className={`${button} bg-[#6B3FA0] text-white`}>Next step</button>
        <button type="button" onClick={() => { if (step === last) setStep(0); setPlaying((on) => !on); }} className={`${button} border border-stone-300 bg-white text-stone-800`}>{playing ? 'Pause' : step === last ? 'Play again' : 'Play all'}</button>
        <span className="ml-auto text-[14px] text-stone-500">Step {step + 1} of {last + 1}</span>
      </div>
      <div aria-live={playing ? 'off' : 'polite'} className="mt-4 min-h-[190px]">
        <h4 className="text-[18px] font-semibold text-stone-900">{current.title}</h4>
        <p className="mt-1 text-[17px] leading-relaxed text-stone-800"><TermText text={current.narration} index={index} currentSlug={activeSlug} onSelect={onSelect} /></p>
        {current.schematicNote ? <p className="mt-2 text-[14px] text-stone-600"><strong>Take care:</strong> <SciText text={current.schematicNote} /></p> : null}
        <div className="mt-3"><Citations refs={current.evidence} onCite={onCite} quotes /></div>
        <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Terms in this step">
          {current.slugs.map((slug) => <button key={slug} type="button" onClick={() => onSelect(slug)} disabled={slug === activeSlug} className={`min-h-[44px] rounded-full border border-stone-300 bg-white px-4 text-[14px] text-stone-800 disabled:bg-stone-100 disabled:text-stone-500 ${FOCUS}`}>{labelFor(slug)}</button>)}
        </div>
      </div>
    </section>
  );
};
