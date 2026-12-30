import React from 'react';
import { FlaskConical } from 'lucide-react';

import { SYNTHETIC_DATA_NOTICE } from './synthetic';

/**
 * The label every product demo carries at the top and bottom of its content.
 * It is not dismissible: a screenshot of a demo must never read as a live show
 * or a real membership roster.
 */
export default function SyntheticDemoBanner({ product }: { product: string }) {
  return (
    <div
      role="note"
      data-testid="synthetic-demo-banner"
      className="rounded-2xl border border-amber-300/40 bg-amber-300/10 p-4 text-amber-100"
    >
      <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em]">
        <FlaskConical className="h-4 w-4" /> {product} · synthetic demo · NO_API_MODE
      </div>
      <p className="text-sm leading-relaxed text-amber-50/85">{SYNTHETIC_DATA_NOTICE}</p>
    </div>
  );
}

/** Small shared building blocks so the four demos read as one product family. */
export function DemoCard({
  title,
  children,
  aside,
}: {
  title: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-2xl text-white">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function DemoNotice({ tone, children }: { tone: 'ok' | 'refused'; children: React.ReactNode }) {
  return (
    <p
      role="status"
      className={
        tone === 'ok'
          ? 'rounded-lg border border-emerald-300/30 bg-emerald-300/10 px-3 py-2 text-sm text-emerald-100'
          : 'rounded-lg border border-rose-300/40 bg-rose-300/10 px-3 py-2 text-sm text-rose-100'
      }
    >
      {children}
    </p>
  );
}

export const demoButton =
  'min-h-[44px] rounded-full border border-emerald-200/40 bg-emerald-300/10 px-4 py-2 text-sm text-emerald-50 hover:bg-emerald-300/20 disabled:cursor-not-allowed disabled:opacity-40';

export const demoInput =
  'min-h-[44px] w-full rounded-lg border border-white/15 bg-[#11101b] px-3 py-2 text-sm text-white';
